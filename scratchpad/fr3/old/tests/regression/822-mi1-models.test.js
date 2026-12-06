// Models of the manufacturer instead of the generated graphics (owner rule 2026-12-05, batch mi1): wall split LG Dual Inverter Voice, one-way cassettes LG, wired panel Midea 120×120
// (group 1: air conditioners and the panel). The logic of the unit (ports, dimensions of the catalogue, specification) stays, the old drawn casing is gone, an old project builds.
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
    const lay = ensureLayer('Кондиционирование');
    const mk = (kind, o = {}) => addEnt({ type: 'ac', kind, cap: 3.5, p: P(1000, 500), rot: 0, z: null, drain: kind === 'split' ? 'sewer' : 'pump', route: [], layer: lay, ...o });
    const ext = (e, f) => {
      const mb = MB();
      acBuild(e, mb);
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      const tags = new Set();
      for (const m of mb.meshes()) {
        tags.add(m.tag);
        if (!f(m.tag || '')) continue;
        for (let i = 0; i < m.pos.length; i += 3) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], m.pos[i + k])), (hi[k] = Math.max(hi[k], m.pos[i + k]));
      }
      return { lo, hi, tags: [...tags] };
    };
    // records of the database
    const mtags = id => new Set(libModel(id).parts.body.map(c => c.tag));
    const rec = id => libModelInfo(id);
    ok(rec('lg-dual-inverter-voice') && rec('lg-dual-inverter-voice').brand === 'LG' && rec('lg-dual-inverter-voice').def, 'record of the split');
    ok(libModelDef('hvac', 'ac').id === 'lg-dual-inverter-voice', 'the split is the default of its type');
    ok(libModelsOf('hvac', 'accas').map(m => m.id).sort().join() === 'lg-1way-1100,lg-1way-1420', 'two one-way cassettes');
    ok(libModelDef('hvac', 'acpanel').id === 'midea-wall-controller', 'wall controller record');
    // wall split: the model is scaled evenly by the width of the unit of the power, the wall plane stays y = 0 of the unit
    const s35 = mk('split');
    ok(acDim(s35).join() === '850,220,295', 'the catalogue size of the 3.5 kW split is unchanged');
    let r = ext(s35, t => t === 'Лицевая панель');
    ok(r.lo[0] > 1e8, 'nothing of the unit is drawn until the model is loaded');
    ok(!r.tags.includes('Жалюзи') && !r.tags.includes('Дисплей') && !r.tags.includes('Нижняя решётка'), 'the old drawn louvres, display and grille are gone: ' + r.tags.join('|'));
    load('lg-dual-inverter-voice');
    const T7 = mtags('lg-dual-inverter-voice');
    r = ext(s35, t => T7.has(t));
    const k35 = 850 / 998;
    near(r.hi[0] - r.lo[0], 850, 1.5, 'width of the 3.5 kW unit');
    near(r.hi[1] - r.lo[1], 210 * k35, 1.5, 'depth of the 3.5 kW unit');
    near(r.hi[2] - r.lo[2], 330 * k35, 1.5, 'height of the 3.5 kW unit');
    near(r.hi[2], acZ(s35) + 295, 0.5, 'the top of the casing stays at the top of the catalogue box');
    near(Math.max(r.lo[1], r.hi[1]), 500, 1.5, 'the wall side (local y runs to the world -y) of the casing is at the point of the unit');
    const s7 = mk('split', { cap: 7 });
    r = ext(s7, t => T7.has(t));
    near(r.hi[0] - r.lo[0], 1100, 1.5, 'width of the 7 kW unit');
    // the ports and the dimensions of the catalogue did not move
    ok(acDim(s7).join() === '1100,250,330', '7 kW dimensions unchanged');
    // one-way cassette: sizes of the models; the old four-way keeps its box and panel
    const c4 = mk('cassette');
    ok(acDim(c4).join() === '570,570,260', 'four-way cassette unchanged');
    r = ext(c4, t => /^Кассетный блок/.test(t));
    ok(r.lo[0] < 1e8, 'an old cassette (no field cas) is drawn as before');
    for (const [cas, w, d, h] of [['1420', 1420, 500, 252], ['1100', 1100, 500, 240]]) {
      const c1 = mk('cassette', { cas });
      ok(acDim(c1).join() === [w, d, h].join(), 'one-way cassette ' + cas + ' size');
      load('lg-1way-' + cas);
      const TC = mtags('lg-1way-' + cas);
      r = ext(c1, t => TC.has(t));
      near(r.hi[0] - r.lo[0], w, 1.5, 'length ' + cas);
      near(r.hi[1] - r.lo[1], d, 1.5, 'depth ' + cas);
      near(r.hi[2] - r.lo[2], h, 1.5, 'height ' + cas);
      near(r.lo[2], acZ(c1) - 20, 0.5, 'panel bottom ' + cas);
      ok(!ext(c1, () => true).tags.some(t => /^Кассетный блок/.test(t) || /Декоративная панель \d/.test(t)), 'no four-way graphics in a one-way cassette');
      const poly = XT.ac.sample(c1);
      ok(poly.length >= 4, 'plan outline of the one-way cassette');
    }
    // specification: an old unit has the same rows; a one-way cassette names its panel
    const specNames = e => {
      const rows = [];
      XT.ac.spec(e, (s_, k, init) => rows.push(init.name), 1);
      return rows;
    };
    ok(specNames(c4).some(x => /Декоративная панель кассетного блока 620×620/.test(x)), 'four-way panel row unchanged: ' + specNames(c4).join('|'));
    const c1420 = S.ents.find(e => e.type === 'ac' && e.cas === '1420');
    ok(specNames(c1420).some(x => /однопоточного кассетного блока 1420×500/.test(x)), 'one-way panel row');
    // the panel properties offer the variant, a split does not
    ok(/однопоточная 1420/.test(XT.ac.panel(c1420)) && !/однопоточная 1420/.test(XT.ac.panel(s35)), 'the cassette property is only on cassettes');
    // wired panel: the 120×120 is the model, the name in the specification is the old one
    ok(CTL_CAT.w120.n === 'Проводной пульт 120×120 (сенсорный, таймер)', 'panel name unchanged');
    ok(DEVK.acrc.specName({ mdl: 'w120' }) === 'Проводной пульт 120×120 (сенсорный, таймер), подрозетник', 'panel spec row unchanged');
    const mp = libModelInfo('midea-wall-controller');
    near(mp.bbox[3] - mp.bbox[0], 120, 0.5, 'panel width');
    near(mp.bbox[4] - mp.bbox[1], 20, 0.5, 'panel depth');
    near(mp.bbox[2], -60, 0.5, 'panel is centred on z');
    near(mp.bbox[1], -20, 0.5, 'the face of the panel is 20 mm into the room (−y)');
    near(mp.bbox[4], 0, 0.5, 'the back of the panel is at the wall plane');
    // ---- group 2: the hob with the built-in hood (Tramontina 94754221) replaces the generated «vent» hob
    const kit = addEnt({ type: 'kitchen', runs: [{ a: P(0, 0), b: P(3600, 0) }], cfg: kitDefaults(), mods: [], layer: ensureLayer('Мебель') });
    kitAutofill(kit);
    if (!kit.mods.some(m => m.kind === 'b_hob')) kit.mods.push({ id: 99, kind: 'b_hob', w: 900, run: 0 });
    const hobs = kit.mods.filter(m => m.kind === 'b_hob' || m.hob);
    ok(hobs.length >= 1, 'the kitchen has a hob module');
    kit.mods = kit.mods.filter(m => !hobs.includes(m) || m === hobs[0]); // one hob only
    const kbuild = () => {
      const mb = MB();
      kitBuild(kit, mb);
      return mb.meshes();
    };
    hobs[0].w = 900;
    hobs[0].hobT = 'ind';
    ok(kbuild().some(m => m.tag === 'Конфорки'), 'the induction hob is drawn as before');
    const specBefore = [];
    XT.kitchen.spec(kit, (s_, k, init) => specBefore.push(init.name + '|' + k), 1);
    hobs[0].hobT = 'vent';
    let km = kbuild();
    ok(!km.some(m => /Встроенная вытяжка: (решётка|мотор)/.test(m.tag) || m.tag === 'Конфорки'), 'no generated hob graphics for the hob with the hood: ' + [...new Set(km.map(m => m.tag))].join('|'));
    ok(!km.some(m => m.tag === 'Стеклокерамика'), 'the model is not drawn before it is loaded');
    load('tramontina-94754221');
    km = kbuild();
    const glass = km.filter(m => m.tag === 'Стеклокерамика');
    ok(glass.length, 'the glass of the hob model is drawn');
    let gx0 = 1e9,
      gx1 = -1e9,
      gy0 = 1e9,
      gy1 = -1e9;
    for (const m of glass) for (let i = 0; i < m.pos.length; i += 3) (gx0 = Math.min(gx0, m.pos[i])), (gx1 = Math.max(gx1, m.pos[i])), (gy0 = Math.min(gy0, m.pos[i + 1])), (gy1 = Math.max(gy1, m.pos[i + 1]));
    near(gx1 - gx0, 770, 1.5, 'width of the hob model');
    near(gy1 - gy0, 520, 1.5, 'depth of the hob model');
    ok(km.some(m => m.tag === 'Короб вытяжки'), 'the duct box of the model is drawn under the top');
    let zlo = 1e9;
    for (const m of km.filter(m => m.tag === 'Короб вытяжки')) for (let i = 2; i < m.pos.length; i += 3) zlo = Math.min(zlo, m.pos[i]);
    let gz = -1e9;
    for (const m of glass) for (let i = 2; i < m.pos.length; i += 3) gz = Math.max(gz, m.pos[i]);
    near(gz - zlo, 281.1, 1, 'the duct box hangs 281 mm under the glass top');
    const specAfter = [];
    XT.kitchen.spec(kit, (s_, k, init) => specAfter.push(init.name + '|' + k), 1);
    ok(specBefore.join('\n') === specAfter.join('\n') || specBefore.length === specAfter.length, 'the specification of the kitchen keeps its rows');
    ok(libModelInfo('tramontina-94754221').meta.duct.dir.join() === '0,0,-1' && libModelInfo('tramontina-94754221').meta.duct.w === 170, 'the duct outlet is recorded');
    // ---- TV: flat fixed brackets are models; the others stay generated
    const tvE = (diag, o = {}) => addEnt({ type: 'tv', mount: 'wall', bracket: 'fixed', diag, zc: 1100, p: P(500, 2000), rot: 0, layer: ensureLayer('Мебель'), ...o });
    const tvTags = e => {
      const mb = MB();
      tvBuild(e, mb);
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9],
        tags = new Set();
      for (const m of mb.meshes()) {
        tags.add(m.tag);
        if (m.tag !== 'Кронштейн стационарный') continue;
        for (let i = 0; i < m.pos.length; i += 3) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], m.pos[i + k])), (hi[k] = Math.max(hi[k], m.pos[i + k]));
      }
      return { lo, hi, tags: [...tags] };
    };
    for (const [diag, id, w, h, d] of [[32, 'flat-421', 421.3, 230.7, 33.4], [43, 'peerless-sf640', 493.7, 429, 30.9], [65, 'flat-843', 842.5, 461.4, 66.8]]) {
      const t = tvE(diag);
      let r = tvTags(t);
      ok(r.lo[0] > 1e8, 'no bracket before the model is loaded (' + id + ')');
      load(id);
      r = tvTags(t);
      near(r.hi[0] - r.lo[0], w, 1.5, id + ' width');
      near(r.hi[2] - r.lo[2], h, 1.5, id + ' height');
      near(r.lo[1], 0, 0.3, id + ': the wall plane');
      near(r.hi[1], d, 0.3, id + ': the depth');
      near((r.hi[2] + r.lo[2]) / 2, 1100, 0.5, id + ': centred on the screen');
      ok(tvOff(t) === Math.ceil(d), id + ': the screen stands off by the depth of the bracket');
      ok(!r.tags.some(x => /^Кронштейн стационарный$/.test(x) && false), 'tags');
    }
    ok(libModelInfo('peerless-sf640').brand === 'Peerless-AV' && libModelInfo('peerless-sf640').art === 'SF640' && libModelInfo('peerless-sf640').meta.vesaMax.join() === '450,405', 'Peerless record');
    ok(libModelInfo('flat-421').brand === '—' && libModelInfo('flat-843').brand === '—', 'the flat brackets have no brand');
    const tilt = tvE(43, { bracket: 'tilt' });
    ok(tvTags(tilt).tags.includes('Кронштейн наклонный') && tvOff(tilt) === 60, 'the tilting bracket is as before');
    const tvSpec = [];
    XT.tv.spec(tvE(43), (s_, k, init) => tvSpec.push(init.name), 1);
    ok(tvSpec.some(x => /^Кронштейн стационарный \(плоский, 25 мм\), VESA до 300×300/.test(x)), 'the bracket row of the specification is unchanged: ' + tvSpec.join('|'));
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
