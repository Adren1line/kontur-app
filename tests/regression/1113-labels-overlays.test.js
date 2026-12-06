// fo3: the rest of the captions and zones in «видно / тускло / нет» (core/overlays.js): cable and group captions, duct captions,
// «Ф…» of the freon, floor-heating and air-conditioner captions, room captions, door swings; each of them in three states changes
// what the plan (DXF recorder) draws; a sheet viewport with its own state / «как в модели»; the groups of the registry; an old
// project (no S.x.ovl) draws everything as before.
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
    S.ceil = 2700;
    const OX = 0;
    const W = (a, b) => addEnt({ type: 'wall', a, b, th: 200, h: 2700, z: 0, wt: 'wt_gb', layer: 'Стены' });
    const w1 = W(P(OX - 100, -100), P(OX + 5100, -100));
    W(P(OX + 5100, -100), P(OX + 5100, 4100));
    W(P(OX + 5100, 4100), P(OX - 100, 4100));
    W(P(OX - 100, 4100), P(OX - 100, -100));
    syncWalls();
    addEnt({ type: 'door', host: w1.id, t: 1200, w: 900, h: 2100, sill: 0, layer: 'Двери' });
    // an air conditioner with its freon and drain lines
    startCmd('ac', mkAC());
    commandsState.cmd.onPoint(P(OX + 2500, 10));
    commandsState.cmd.onPoint(P(OX + 2500, -210));
    endCmd(true);
    const ac = S.ents.find(e => e.type === 'ac');
    ac.route = [P(OX + 1000, 60)];
    XT.ac.action(ac, 'acsplit');
    // a socket, a switch and a wire between them (group number + the cable caption)
    const so = addEnt({ type: 'dev', kind: 'sock1', p: P(300, 3000), rot: 0, z: 300, group: 3, layer: 'Электрика' });
    const so2 = addEnt({ type: 'dev', kind: 'sock1', p: P(4300, 3000), rot: 0, z: 300, group: 3, layer: 'Электрика' });
    addEnt({ type: 'wire', pts: [P(300, 3000), P(4300, 3000)], group: 3, cable: 'ВВГнг(А)-LS 3×2,5', method: 'ceil', z: methodZ('ceil'), from: so.id, to: so2.id, layer: 'Электрика' });
    // a duct with a system and a flow
    addEnt({ type: 'duct', sys: 'П1', flow: 120, w: 200, h: 100, shape: 'rect', z: 2300, pts: [P(500, 1500), P(4500, 1500)], layer: 'Вентиляция' });
    // a floor zone: the room caption
    addEnt({ type: 'floorz', pts: [P(0, 0), P(5000, 0), P(5000, 4000), P(0, 4000)], pre: 'eng', name: 'Кухня', ffl: 0, layers: floorLayersOf('eng'), slope: { mode: 'none' }, cover: { mat: 'eng', pat: 'deck', size: '190x1900', col: '#b48a5e', trans: {} }, layer: ensureLayer('Полы') });
    // a floor heating zone
    addEnt({ type: 'ufh', kind: 'electric', pts: [P(3000, 500), P(4800, 500), P(4800, 1300), P(3000, 1300)], layer: 'Отопление' });
    documentState.docVer++;

    const texts = cad => cad.ents.filter(e => e.t === 'text' && e.s).map(e => String(e.s));
    const count = (cad, re) => texts(cad).filter(s => re.test(s)).length;
    const dimLayer = cad => cad.ents.filter(e => e.layer === OV_DIM.dxf).length;
    const plan = () => planCad({ scale: 40 });
    // overlay -> a probe: how many primitives it gives (null — all primitives of the plan)
    const probes = {
      cable: c => count(c, /гр\.3 · .*м/),
      duct: c => count(c, /П1 · /),
      freon: c => count(c, /^Ф /),
      ufh: c => count(c, /^Тёплый пол/),
      roomlbl: c => count(c, /^Кухня: /),
      swing: c => c.ents.length
    };
    const base = {};
    let c = plan();
    for (const id of Object.keys(probes)) {
      base[id] = probes[id](c);
      ok(OVERLAYS.some(o => o.id === id), 'in the registry: ' + id);
      if (id !== 'swing') ok(base[id] > 0, id + ': drawn by default: ' + texts(c).join('|'));
    }
    ok(dimLayer(c) === 0, 'default: nothing on the dim layer');
    const nAll = c.ents.length;
    for (const id of Object.keys(probes)) {
      S.x.ovl = { [id]: 'off' };
      documentState.docVer++;
      c = plan();
      ok(overlayVis(id) === 'off', id + ' off state');
      if (id === 'swing') ok(c.ents.length < nAll, 'swing off: fewer primitives ' + c.ents.length + '/' + nAll);
      else ok(probes[id](c) < base[id], id + ' off: caption is gone ' + probes[id](c) + '/' + base[id]);
      ok(dimLayer(c) === 0, id + ' off: nothing dim');
      S.x.ovl = { [id]: 'dim' };
      documentState.docVer++;
      c = plan();
      ok(probes[id](c) === base[id] || id === 'swing', id + ' dim: still drawn ' + probes[id](c) + '/' + base[id]);
      ok(dimLayer(c) > 0, id + ' dim: on the dim layer');
    }
    // the groups of the registry
    const grp = id => (OVERLAYS.find(o => o.id === id) || {}).group;
    ok(grp('cable') === 'eng' && grp('freon') === 'eng' && grp('duct') === 'eng', 'engineering captions: one group');
    ok(grp('swing') === 'zone' && grp('roomlbl') === 'room' && grp('ceil') === 'room', 'zones and room captions');
    ok(['Расчёты', 'Подписи инженерии', 'Зоны', 'Подписи помещений'].every(t => OV_GROUPS.some(g => g[1] === t)), 'group names');
    // old project: nothing set → everything as before
    delete S.x.ovl;
    documentState.docVer++;
    c = plan();
    ok(c.ents.length === nAll && dimLayer(c) === 0, 'old project: the same plan');
    // a sheet: two viewports of one plan, the room and cable captions hidden in one
    const sh = addSheet('Подписи');
    const A = addPlanVp(sh, { x: 20, y: 20, w: 120, h: 120, scale: 50, title: 'A' });
    const B = addPlanVp(sh, { x: 150, y: 20, w: 120, h: 120, scale: 50, title: 'B' });
    const sheetCad = () => sheetsCad([sh]);
    documentState.docVer++;
    let sc = sheetCad();
    const nA = count(sc, /^Кухня: /),
      nC = count(sc, /гр\.3 · /);
    ok(nA === 2 && nC === 2, 'as in the model: both viewports show them ' + nA + '/' + nC);
    vpOvlSet(A, 'roomlbl', 'off');
    vpOvlSet(A, 'cable', 'off');
    vpOvlSet(B, 'cable', 'dim');
    documentState.docVer++;
    sc = sheetCad();
    ok(count(sc, /^Кухня: /) === 1 && count(sc, /гр\.3 · /) === 1, 'A hides, B shows: ' + count(sc, /^Кухня: /) + '/' + count(sc, /гр\.3 · /));
    ok(sc.ents.some(e => e.layer === OV_DIM.dxf && /гр\.3/.test(e.s || '')), 'B: cable captions dim');
    ok(overlayVis('cable') === 'on' && ovState.vp === null, 'context restored');
    vpOvlSet(A, null, 'model');
    // the marks (check triangles) are a registry overlay too, on a sheet as well
    vpOvlSet(B, 'marks', 'off');
    ok(vpOvlState(B, 'marks') === 'off' && overlayVis('marks', { vp: B }) === 'off', 'marks per viewport');
    // the same view on two sheets: the states live in each viewport; the other sheet, the project view and the model do not change
    const sh2 = addSheet('Другой лист');
    const A2 = addPlanVp(sh2, { x: 20, y: 20, w: 120, h: 120, scale: 50, title: 'A' });
    A2.src = JSON.parse(JSON.stringify(A.src));
    S.x.ovl = { cable: 'dim' };
    const modelBefore = JSON.stringify(S.x.ovl);
    vpOvlSet(A, 'cable', 'off');
    vpOvlSet(A2, 'cable', 'on');
    ok(A.ovl.cable === 'off' && A2.ovl.cable === 'on', 'own states on two sheets');
    ok(vpOvlState(B, 'cable') === 'dim' || vpOvlState(B, 'cable') === 'model', 'other viewport untouched');
    ok(JSON.stringify(S.x.ovl) === modelBefore, 'the model is not touched');
    documentState.docVer++;
    const s1 = sheetsCad([sh]);
    const s2 = sheetsCad([sh2]);
    ok(count(s2, /гр\.3 · /) === 1 && !s2.ents.some(e => e.layer === OV_DIM.dxf && /гр\.3/.test(e.s || '')), 'sheet 2: shown in full');
    ok(count(s1, /гр\.3 · /) === 1, 'sheet 1: A hidden, B (dim) drawn: ' + count(s1, /гр\.3 · /));
    ok(vpOvlHTML(A, x => x, 'Подписи / A').includes('Видимость: Подписи / A'), 'the title says what is edited');
    delete S.x.ovl;
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
