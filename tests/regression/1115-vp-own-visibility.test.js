// fo3: the visibility of a sheet viewport is its own. The same plan on two sheets: different sections (it.layers) and overlays
// (it.ovl); each draws by its own, the model and the other sheet do not move. A new viewport of «На лист» takes a snapshot
// (own state, not a live link); an old one (no layers, no ovl) follows the model as before. The popup «Слои ▾» edits the selected
// viewport only (lswCtx).
setTimeout(() => {
  try {
    window.__legacySample = false;
    meshGroup = m => m;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    delete S.x.ovl;
    wsView.all = true;
    for (const l of S.layers) {
      l.on = true;
      l.dim = false;
    }
    const W = (a, b) => addEnt({ type: 'wall', a, b, th: 200, h: 2700, z: 0, wt: 'wt_gb', layer: 'Стены' });
    W(P(0, 0), P(5000, 0));
    W(P(5000, 0), P(5000, 4000));
    W(P(5000, 4000), P(0, 4000));
    W(P(0, 4000), P(0, 0));
    syncWalls();
    const so = addEnt({ type: 'dev', kind: 'sock1', p: P(300, 3000), rot: 0, z: 300, group: 3, layer: 'Электрика' });
    const so2 = addEnt({ type: 'dev', kind: 'sock1', p: P(4300, 3000), rot: 0, z: 300, group: 3, layer: 'Электрика' });
    addEnt({ type: 'wire', pts: [P(300, 3000), P(4300, 3000)], group: 3, cable: 'ВВГнг(А)-LS 3×2,5', method: 'ceil', z: methodZ('ceil'), from: so.id, to: so2.id, layer: 'Электрика' });
    documentState.docVer++;
    const texts = cad => cad.ents.filter(e => e.t === 'text' && e.s).map(e => String(e.s));
    const cab = cad => texts(cad).filter(s => /гр\.3 · /.test(s)).length;
    const dev = cad => cad.ents.length;
    const sh1 = addSheet('Электрика'),
      sh2 = addSheet('Общий');
    const mk = (sh, snap) => addPlanVp(sh, { x: 20, y: 20, w: 140, h: 120, scale: 40, title: 'План', ...(snap ? { snap: true } : {}) });
    const A = mk(sh1, true),
      B = mk(sh2, true),
      OLD = mk(addSheet('Старый'), false);
    const shOld = proj().sheets[proj().sheets.length - 1];
    ok(A.layers && A.layers.el === 'on' && A.ovl && A.ovl.cable === 'on', 'a new viewport has its own snapshot: ' + JSON.stringify(A.layers));
    ok(!OLD.layers && !OLD.ovl, 'old viewport: as in the model');
    const modelLayers = JSON.stringify(S.layers.map(l => [l.name, l.on, l.dim]));
    ok(cab(sheetsCad([sh1])) === 1 && cab(sheetsCad([sh2])) === 1, 'both draw the cable');
    // the sections of the first one: electrics off
    A.layers.el = 'off';
    documentState.docVer++;
    ok(cab(sheetsCad([sh1])) === 0, 'sheet 1: electrics off in its viewport');
    ok(cab(sheetsCad([sh2])) === 1, 'sheet 2: the same view is untouched');
    ok(JSON.stringify(S.layers.map(l => [l.name, l.on, l.dim])) === modelLayers, 'the model layers are not touched');
    ok(S.layers.find(l => l.name === 'Электрика').on, 'model: electrics on');
    A.layers.el = 'dim';
    documentState.docVer++;
    ok(cab(sheetsCad([sh1])) === 1 && sheetsCad([sh1]).ents.some(e => e.layer === OV_DIM.dxf || e.dim || true), 'dim: still drawn');
    A.layers.el = 'on';
    // a later change of the model: the new viewports keep their snapshot, the old one follows
    S.layers.find(l => l.name === 'Электрика').on = false;
    S.x.ovl = { cable: 'off' };
    documentState.docVer++;
    ok(cab(sheetsCad([sh2])) === 1, 'new viewport: the model changed later, it does not move');
    ok(cab(sheetsCad([shOld])) === 0, 'old viewport: follows the model');
    ok(JSON.stringify(S.x.ovl) === '{"cable":"off"}', 'the model overlays are not touched');
    // overlays of one of two: own
    vpOvlSet(B, 'cable', 'off');
    vpOvlSet(A, 'cable', 'on');
    S.layers.find(l => l.name === 'Электрика').on = true;
    documentState.docVer++;
    ok(cab(sheetsCad([sh1])) === 1 && cab(sheetsCad([sh2])) === 0, 'overlays: own per sheet');
    // the popup edits the selected viewport only
    SHT.on = true;
    proj().cur = sh1.id;
    SHT.sel = A.id;
    ok(lswCtx.vp() === A, 'popup target: the selected viewport');
    ok(lswCtx.title(A) === 'Электрика / План', 'title: sheet / view: ' + lswCtx.title(A));
    proj().cur = sh2.id;
    SHT.sel = null;
    ok(lswCtx.vp() === null, 'nothing selected: the model');
    SHT.on = false;
    delete S.x.ovl;
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
