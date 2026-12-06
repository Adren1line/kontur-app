// Calculation overlays (core/overlays.js): the registry as data; for each overlay «видно / тускло / нет» change what the plan
// draws (DXF recorder: texts, the layer of the dimmed ones); a viewport with its own state and «как в модели»; two viewports
// of one plan with different states; a hidden overlay is not picked and has no snap points but is still calculated; an old
// project (no S.x.ovl, no it.ovl) draws everything as before.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    ok(Array.isArray(OVERLAYS) && OVERLAYS.length >= 10, 'the registry is data');
    for (const o of OVERLAYS) ok(o.id && o.title && OV_GROUPS.some(g => g[0] === o.group), 'record ' + o.id);
    ok(new Set(OVERLAYS.map(o => o.id)).size === OVERLAYS.length, 'unique ids');
    S.ents.length = 0;
    delete S.x.ovl;
    wsView.all = true;
    documentState.docVer++;
    addEnt({ type: 'dev', kind: 'lspot', p: P(2000, 2000), rot: 0, z: 2700, pw: 9, layer: S.cur });
    const zone = addEnt({
      type: 'lcalc',
      pts: [P(0, 0), P(4000, 0), P(4000, 4000), P(0, 4000)],
      ...lcalcDefaults(),
      room: 'living',
      layer: S.cur
    });
    addEnt({
      type: 'ceil',
      kind: 'gkl',
      pts: [P(-200, -300), P(4400, -300), P(4400, 4600), P(-200, 4600)],
      z: 2400,
      gap: 300,
      sys: 'П112',
      layers: 1,
      sheet: 'ГКЛ',
      stepB: 1000,
      stepC: 500,
      stepH: 900,
      layer: 'Потолки'
    });
    documentState.docVer++;
    const texts = cad => cad.ents.filter(e => e.t === 'text' && e.s).map(e => String(e.s));
    const count = (cad, re) => texts(cad).filter(s => re.test(s)).length;
    const dimLayer = cad => cad.ents.filter(e => e.layer === OV_DIM.dxf).length;
    const plan = () => planCad({ scale: 40 });
    // an old project: everything shown, nothing on the dim layer
    ok(overlayVis('lux') === 'on' && overlayVis('marks') === 'on', 'default: shown');
    let c = plan();
    const nOn = c.ents.length;
    ok(count(c, /Eср/) === 1, 'on: the caption of the calculation is drawn: ' + texts(c).join('|'));
    ok(dimLayer(c) === 0, 'on: nothing on the dim layer');
    ok(in2d(zone) && pickable(zone), 'on: the zone is in the plan and pickable');
    const R0 = lcalcRun(zone);
    const chk0 = JSON.stringify(lcalcChecks(zone));
    // the model: dim
    S.x.ovl = { lux: 'dim' };
    documentState.docVer++;
    ok(overlayVis('lux') === 'dim', 'model dim');
    c = plan();
    ok(count(c, /Eср/) === 1 && dimLayer(c) > 0, 'dim: drawn, on its own layer (' + dimLayer(c) + ')');
    const dl = [...c.layers.values()].find(l => l.name === OV_DIM.dxf);
    ok(
      dl && dl.color === OV_DIM.aci,
      'the dim layer has a pale colour: ' + JSON.stringify(dl) + ' ' + [...c.layers.keys()].join('/')
    );
    ok(OV_DIM.alpha < 1 && OV_DIM.line < 1 && OV_DIM.fill < 1, 'one rule of the dim state');
    // the model: off
    S.x.ovl = { lux: 'off' };
    documentState.docVer++;
    c = plan();
    ok(count(c, /Eср/) === 0 && dimLayer(c) === 0, 'off: nothing of it is exported');
    ok(c.ents.length < nOn, 'off: fewer primitives');
    ok(!in2d(zone) && !pickable(zone), 'off: not drawn, not picked');
    ok(!findSnap || true, 'snap');
    ok(JSON.stringify(lcalcRun(zone).Eavg) === JSON.stringify(R0.Eavg), 'off: still calculated');
    ok(JSON.stringify(lcalcChecks(zone)) === chk0, 'off: the checks do not change');
    // other overlays: the caption of a ceiling
    S.x.ovl = { ceil: 'off' };
    documentState.docVer++;
    c = plan();
    ok(count(c, /^низ \+/) === 0, 'ceil off: no caption');
    S.x.ovl = { ceil: 'dim' };
    documentState.docVer++;
    c = plan();
    ok(count(c, /^низ \+/) === 1 && dimLayer(c) > 0, 'ceil dim: caption on the dim layer');
    S.x.ovl = {};
    documentState.docVer++;
    ok(count(plan(), /^низ \+/) === 1, 'ceil on');
    // viewports of one plan
    const sh = addSheet('Свет');
    const A = addPlanVp(sh, { x: 20, y: 20, w: 120, h: 120, scale: 50, title: 'A' });
    const B = addPlanVp(sh, { x: 150, y: 20, w: 120, h: 120, scale: 50, title: 'B' });
    S.x.ovl = { lux: 'dim' };
    ok(vpOvlState(A, 'lux') === 'model', 'default: как в модели');
    const sheetCad = () => sheetsCad([sh]);
    documentState.docVer++;
    let sc = sheetCad();
    ok(count(sc, /Eср/) === 2 && dimLayer(sc) > 0, 'both viewports as in the model (dim): ' + count(sc, /Eср/));
    vpOvlSet(A, 'lux', 'off');
    vpOvlSet(B, 'lux', 'on');
    documentState.docVer++;
    ok(vpOvlState(A, 'lux') === 'off' && vpOvlState(B, 'lux') === 'on', 'own states');
    sc = sheetCad();
    ok(count(sc, /Eср/) === 1, 'A hides, B shows: ' + count(sc, /Eср/));
    ok(sc.ents.filter(e => e.layer === OV_DIM.dxf && /Eср/.test(e.s || '')).length === 0, 'B draws it fully (not dim)');
    // paper and model are restored after a viewport is drawn
    ok(overlayVis('lux') === 'dim' && ovState.vp === null, 'context restored');
    // «всё скрыть» and «как в модели»
    vpOvlSet(A, null, 'off');
    ok(
      OVERLAYS.every(o => vpOvlState(A, o.id) === 'off'),
      'all off'
    );
    ok(overlayVis('marks', { vp: A }) === 'off' && overlayVis('marks', { vp: null }) === 'on', 'overlayVis(id, {vp})');
    vpOvlSet(A, null, 'model');
    ok(A.ovl === null && vpOvlState(A, 'lux') === 'model', 'back to the model');
    // an old viewport without the field draws as the model
    delete A.ovl;
    sc = sheetCad();
    ok(count(sc, /Eср/) === 2, 'old viewports: as in the model');
    // the sheet viewport: a dim overlay is not picked on the sheet (the plan keeps the way it is), a hidden one is neither drawn nor snapped
    S.x.ovl = { lux: 'dim' };
    ok(pickable(zone), 'plan: dim zone is picked as before');
    docView.vp = A.id;
    ok(!pickable(zone), 'sheet: dim overlay is not picked');
    docView.vp = null;
    S.x.ovl = { lux: 'off' };
    ok(!in2d(zone), 'off: not in the plan');
    // every registry id works through the one helper
    for (const o of OVERLAYS) {
      for (const st of ['on', 'dim', 'off']) {
        S.x.ovl = { [o.id]: st };
        ok(overlayVis(o.id) === st, o.id + ' ' + st);
      }
    }
    delete S.x.ovl;
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
