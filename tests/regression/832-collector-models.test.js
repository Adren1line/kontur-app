// Parts of the owner's archive in the catalogue of the collector constructor (types mfcol, mfvlv, mffil, mfrdc, mfmtr, mfpmp, mftnk of the model library, kinds
// xcol … xbrk of manifold-parts.js; data tools/gen-mfx.js): the items are in the existing categories, the card of a series has the list of the sizes, the brand is
// only where it is in the name of the folder (Neptun, Valtec, Гейзер) else «Универсальные», the ports come from the geometry (the collector blocks of 2…12
// outlets: the bars, the pitch 50 mm, the systems), insert to a port, the check of the thread, the bill of materials (no invented article), the 3D (the model
// stands where the ports are), the parts of the inlet chain of mfarm are items of the catalogue too.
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
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const found = baker.findModels(path.join(ROOT, 'models', 'src'));
    const load = id => {
      const x = found.find(k => k.json.id === id);
      ok(x, 'model folder ' + id);
      libModelInject(id, kmbDecode(ab(baker.buildModel(x.dir, x.json).kmb)));
    };
    // --- 1. the catalogue: the existing categories, the cards of the series
    const cat = mpCatalog();
    const all = cat.flatMap(g => g.items);
    ok(cat.every(g => MP_CATS.includes(g.cat)) && MP_CATS.length === 13, 'one new category (mo1: the expansion vessels)');
    const X = all.filter(i => i.prm && i.prm.mid);
    ok(X.length >= 60, 'the archive parts are in the catalogue: ' + X.length);
    ok(X.every(i => i.mfr !== 'TECE' && !/\d{5,}/.test(i.label)), 'not TECE, no articles in labels');
    const brands = new Set(X.map(i => i.mfr));
    ok(brands.has('Универсальные') && brands.has('Гейзер') && brands.has('Valtec'), 'brands: ' + [...brands]);
    ok(X.filter(i => i.mfr === 'Универсальные').every(i => !i.art), 'no article is made up');
    const of = (c, re) => cat.find(g => g.cat === c).items.filter(i => re.test(i.card || i.label));
    const cards = mpCatalogCards();
    const card = (c, name) => (cards.find(g => g.cat === c) || { cards: [] }).cards.find(k => k.label === name);
    const blk = card('Коллекторы и гребёнки', 'Коллектор блочный с расходомерами');
    ok(blk && blk.variants.length === 11 && blk.variants.map(v => v.label).join() === Array.from({ length: 11 }, (_, i) => i + 2 + ' вых.').join(), 'blocks 2…12 in one card');
    const blp = card('Коллекторы и гребёнки', 'Коллектор блочный без расходомеров');
    ok(blp && blp.variants.length === 2, 'blocks without flow meters: 5 and 8');
    ok(card('Коллекторы и гребёнки', 'Гребёнка с вентилями 1″×¾″').variants.length === 3, 'combs 1″×¾″: 2…4');
    ok(card('Коллекторы и гребёнки', 'Гребёнка с вентилями ¾″×½″').variants.length === 3, 'combs ¾″×½″: 2…4');
    ok(card('Коллекторы и гребёнки', 'Коллектор гидравлический'), 'the hydraulic collector');
    ok(card('Фильтры и водоподготовка', 'Фильтр-колба').variants.length >= 5, 'flasks');
    ok(card('Фильтры и водоподготовка', 'Фильтр магистральный').variants[0].mfr === 'Гейзер', 'Гейзер BB20');
    ok(card('Фильтры и водоподготовка', 'Фильтр промывной с манометром').variants[0].art === 'VT.389.N.04', 'Valtec article from the datasheet');
    ok(card('Расширительные баки и гидроаккумуляторы', 'Бак расширительный').variants.length === 6, 'tanks: 6 models (the generated wall tank is not offered)');
    ok(card('Насосы и смесительные узлы', 'Насос циркуляционный').variants.length === 7, 'pumps: the parametric one + 6 models (green-34 is split in two)');
    ok(card('Краны и вентили', 'Кран шаровой с «бабочкой»').variants.length === 6, 'butterfly valves: 3 sizes × 2');
    ok(card('Краны и вентили', 'Кран шаровой с рычагом').variants.length === 4, 'lever valves: 4 models');
    ok(card('Редукторы, манометры, термометры', 'Редуктор давления'), 'reducer');
    ok(card('Счётчики', 'Счётчик воды').variants.length === 2, 'meters: the parametric one + the model');
    // --- 2. the node and the ports of a block
    const e = { type: 'fix', kind: 'manifold', p: P(0, 0), rot: 0, z: 0, cfg: mfDefault('ufh', 'plumber') };
    mfMigrate(e);
    e.cfg.parts = [];
    e.cfg.links = [];
    const c = () => e.cfg;
    const put = (kind, mid, p) => {
      const pt = mpNew(kind, { p: p || [0, 60, 900], prm: { mid } });
      c().parts.push(pt);
      return pt;
    };
    const b5 = put('xcol', 'mfcol-blk-05');
    const ps = mpPorts(b5),
      P1 = id => ps.find(q => q.id === id);
    ok(ps.length === 14, 'ports of the block 5: ' + ps.length);
    near(P1('s4').p[0] - P1('s0').p[0], 200, 0.01, 'the pitch is 50 mm');
    near(P1('s0').p[2] - P1('r0').p[2], 195, 0.05, 'the bars are 195 mm apart');
    ok(P1('s0').sys === 'ot' && P1('r0').sys === 'otr', 'systems of the bars');
    ok(P1('s0').thr === '3/4″' && P1('s0').pd === 20 && P1('sS').thr === '1″' && P1('sS').pd === 25, 'threads: outlets 3/4″, ends 1″');
    ok(P1('sF').closed && P1('rF').closed && !P1('sS').closed && !P1('s0').closed, 'the far ends are blind');
    ok(P1('s0').d[2] === -1 && P1('sS').d[0] === -1, 'directions');
    ok(P1('s0').p[1] < P1('r0').p[1] + 1 && P1('s0').p[1] > P1('r0').p[1] - 40, 'the supply bar is nearer to the wall (the same side as TECE)');
    for (const n of [2, 3, 4, 6, 7, 8, 9, 10, 11, 12]) {
      const b = mpNew('xcol', { prm: { mid: 'mfcol-blk-' + String(n).padStart(2, '0') } });
      ok(mpPorts(b).length === 2 * (n + 2), `block ${n}: ports ${mpPorts(b).length}`);
    }
    ok(mpExtPorts(e).length === 12, 'external ports: 10 outlets + 2 inlets: ' + mpExtPorts(e).length);
    // --- 3. insert to a port: new items port to port, the check of the thread
    const comb = put('xcol', 'mfcol-comb-1-4', [600, 60, 900]);
    ok(mpPorts(comb).length === 6 && mpPorts(comb).find(q => q.id === 'o0').thr === '3/4″' && mpPorts(comb).find(q => q.id === 'S').thr === '1″', 'comb: ports');
    let v1 = null,
      f1 = null;
    mpDo(e, cc => (v1 = mpInsertAt(cc, 'xvlv', { part: comb.id, port: 'S' }, 0, { mid: 'mfvlv-butterfly-1' })));
    ok(v1 && v1.k === 'xvlv' && c().links.length === 1, 'valve 1″ inserted at the comb inlet');
    const vb = mpPorts(v1).find(q => !mpLinkOf(c(), { part: v1.id, port: q.id }));
    mpDo(e, cc => (f1 = mpInsertAt(cc, 'xfil', { part: v1.id, port: vb.id }, 0, { mid: 'mffil-flask-big-1' })));
    ok(f1 && c().links.length === 2, 'the flask 1″ is joined to the free end of the valve: two new items port to port');
    ok(mpChecks(e).every(m => !/резьб/.test(m.msg)), 'threads agree: ' + mpChecks(e).map(m => m.msg).join('|'));
    const lk = c().links[1];
    ok(Math.hypot(...mpPortPos(c(), lk.a).map((v, i) => v - mpPortPos(c(), lk.b)[i])) < 0.6, 'the ports meet');
    let v2 = null;
    mpDo(e, cc => (v2 = mpInsertAt(cc, 'xvlv', { part: b5.id, port: 'r0' }, 0, { mid: 'mfvlv-lever-12-ff' })));
    ok(v2 && mpChecks(e).some(m => /Не совпадает резьба/.test(m.msg) && /1\/2″/.test(m.msg)), 'a valve 1/2″ on an outlet 3/4″: the remark about the thread');
    mpDo(e, cc => mpDelete(cc, [v2.id]));
    // the other kinds are placed by the mid too: a tank, a pump, a meter, a reducer
    const tk = put('xtnk', 'mftnk-red-18', [-400, 60, 900]);
    ok(mpPorts(tk).length === 1 && mpPorts(tk)[0].thr === '3/4″' && mpPorts(tk)[0].d[2] === 1, 'tank: one port 3/4″ up');
    const pm = put('xpmp', 'mfpmp-blue-1', [-400, 60, 600]);
    ok(mpPorts(pm).length === 2 && mpPorts(pm)[0].thr === '1″', 'pump: two ports 1″');
    const mt = put('xmtr', 'mfmtr-meter-red', [-400, 60, 300]);
    ok(mpPorts(mt).length === 2, 'meter: two ports');
    const rd = put('xrdc', 'mfrdc-reducer-34', [-400, 60, 100]);
    ok(mpPorts(rd).length === 2 && mpPorts(rd)[1].thr === '3/4″', 'reducer: two ports 3/4″');
    const ge = put('xfil', 'mffil-geyser-bb20', [-800, 60, 600]);
    ok(mpPorts(ge).length === 2, 'Гейзер BB20: two ports');
    // --- 4. the bill of materials: the name, the brand when it is known, the article when it is known
    const rows = mpSpec(e).map(r => r[0] + ' × ' + r[1]);
    ok(rows.some(r => /^Коллектор блочный 5 выходов/.test(r) && !/арт\./.test(r) && r.endsWith(' × 1')), 'spec: block without article: ' + rows.join(' | '));
    ok(rows.some(r => /Гейзер BB20/.test(r) && /, Гейзер/.test(r) && !/арт\./.test(r)), 'spec: brand, no article');
    mpDo(e, cc => (mpPart(cc, ge.id).prm.mid = 'mffil-valtec-389-04'));
    ok(mpSpec(e).some(r => /Valtec VT\.389\.N\.04/.test(r[0]) && /арт\. VT\.389\.N\.04/.test(r[0])), 'spec: article of Valtec');
    // --- 5. the 3D: the stub before the model, the model after it, standing where the ports are
    const build = () => {
      const mb = MB();
      mfBuild(mb, e, { ids: true });
      return mb.meshes();
    };
    const k0 = mfModelsKey();
    const m0 = build();
    ok(m0.length > 0, 'the stub');
    for (const id of ['mfcol-blk-05', 'mfcol-comb-1-4', 'mfvlv-butterfly-1', 'mffil-flask-big-1', 'mftnk-red-18', 'mfpmp-blue-1', 'mfmtr-meter-red', 'mfrdc-reducer-34', 'mffil-valtec-389-04']) load(id);
    ok(mfModelsKey() !== k0, 'the 3D key follows the loaded models');
    const m1 = build();
    const tris = ms => ms.reduce((s, m) => s + (m.idx ? m.idx.length : m.pos.length / 3) / 3, 0);
    ok(tris(m1) > tris(m0) + 20000, 'models have more triangles than the stubs: ' + tris(m0) + ' → ' + tris(m1));
    const ext = id => {
      let lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const m of m1.filter(m => (m.tag || '').split('@')[1] === id))
        for (let i = 0; i < m.pos.length; i += 3)
          for (let k = 0; k < 3; k++) {
            lo[k] = Math.min(lo[k], m.pos[i + k]);
            hi[k] = Math.max(hi[k], m.pos[i + k]);
          }
      return { lo, hi };
    };
    const eb = ext(b5.id);
    near(eb.lo[0], P1('sS').p[0] - 0, 3.5, 'the block begins at the inlet');
    ok(eb.lo[2] < P1('r0').p[2] + 1 && eb.lo[2] > P1('r0').p[2] - 35, 'the outlets of the block are at the ports (the brackets reach 29 mm lower)');
    ok(ext(tk.id).hi[2] > mpPorts(tk)[0].p[2] - 60 && ext(tk.id).hi[2] < mpPorts(tk)[0].p[2] + 5, 'the tank hangs below its port');
    // --- 6. an old node (no new fields) builds as before
    const old = { type: 'fix', kind: 'manifold', p: P(0, 0), rot: 0, z: 0, cfg: mfDefault('ufh', 'plumber') };
    mfMigrate(old);
    const mb2 = MB();
    mfBuild(mb2, old, { ids: true });
    ok(mb2.meshes().length > 0, 'an old node builds');
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL', e.stack || e);
    process.exit(1);
  }
})();
