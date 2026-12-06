// fw1: the fourth switch of «Потолок» in 3D — «Ригели»: every beam (ригель, балка: the type `beam`, any material) is hidden, the
// columns stay (and so do the walls and the lintels over openings, which are no elements); the other three switches are as they
// were; the counter «скрыто N из 4» and «Скрыть всё / показать всё» count the fourth one; a beam of the levels above (3D «все
// этажи») goes with the same switch; a hidden beam keeps no cut of its own.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    S.ceil = 2700;
    delete S.x.lv;
    S.x.top = {};
    S.x.cut = { mode: 'off', h: 400 };
    documentState.docVer++;
    const box = (x, y, w, h) => [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)];
    const beams = [
      addEnt({ type: 'beam', a: P(0, 500), b: P(4000, 500), w: 250, h: 400, zt: 2700, mat: 'rc', layer: 'Конструкции' }),
      addEnt({ type: 'beam', a: P(0, 2500), b: P(4000, 2500), w: 200, h: 300, zt: 2700, mat: 'wood', layer: 'Конструкции' })
    ];
    const col = addEnt({ type: 'col', p: P(100, 100), rot: 0, shape: 'rect', w: 300, d: 300, h: 2700, z: 0, mat: 'rc', layer: 'Конструкции' });
    const wall = addEnt({ type: 'wall', a: P(0, 0), b: P(4000, 0), th: 200, h: 2700, z: 0, wt: 'wt_gb', layer: 'Стены' });
    const roof = addEnt({ type: 'roof', pts: box(0, 0, 5000, 4000), kind: 'flat', slope: 0, ridge: 'along', ov: 400, th: 200, z: 3000, layer: 'Кровля' });
    const ceil = addEnt({ type: 'ceil', kind: 'gkl', pts: box(0, 0, 5000, 4000), z: 2400, gap: 300, sys: 'П112', layers: 1, sheet: 'ГКЛ', stepB: 1000, stepC: 500, stepH: 900, layer: 'Потолки' });
    const slab = addEnt({ type: 'slab', pts: box(0, 0, 5000, 4000), th: 200, z: 2900, layer: 'Перекрытия' });
    const hidden = () => new Set([...cutPlan()].filter(([, v]) => v === 'hide').map(([id]) => id));
    V3.inited = false; // only the switches «Потолок», not the cutaway of walls
    ok(Object.keys(TOPK).length === 4 && TOPK.beam === 'Ригели', 'four switches, the fourth is «Ригели»');
    let h = hidden();
    ok(h.size === 0, 'nothing hidden by default');
    topCfg().beam = true;
    h = hidden();
    for (const b of beams) ok(h.has(b.id), 'a beam (' + b.mat + ') is hidden');
    for (const e of [col, wall, roof, ceil, slab]) ok(!h.has(e.id), e.type + ' stays visible with only the beams switched off');
    ok(h.size === beams.length, 'only the beams: ' + h.size);
    topLabels();
    const lab = document.querySelector('#v3top');
    if (lab) ok(/скрыто 1 из 4/.test(lab.textContent), 'counter: ' + lab.textContent);
    // independent of the other three
    topCfg().roof = true;
    h = hidden();
    ok(h.has(roof.id) && beams.every(b => h.has(b.id)) && !h.has(col.id), 'roof and beams');
    topCfg().roof = false;
    topCfg().beam = false;
    h = hidden();
    ok(h.size === 0, 'beams back');
    // all four: the counter says 4 of 4, columns and walls stay
    for (const k of Object.keys(TOPK)) topCfg()[k] = true;
    h = hidden();
    ok(h.size === beams.length + 3, 'all four kinds: ' + h.size);
    ok(!h.has(col.id) && !h.has(wall.id), 'columns and walls are never hidden');
    topLabels();
    if (lab) ok(/скрыто 4 из 4/.test(lab.textContent), 'counter 4: ' + lab.textContent);
    S.x.top = {};
    // the cutaway of walls does not bring a hidden beam back as a clipped one
    topCfg().beam = true;
    V3.inited = true;
    const saved = { cam: V3.cam, ctl: V3.ctl };
    V3.cam = { position: { x: 2000, y: -6000, z: 3000 }, fov: 45, aspect: 1.5 };
    V3.ctl = { target: { x: 2000, y: 1500, z: 0 } };
    S.x.cut = { mode: 'low', h: 400 };
    try {
      const R = cutPlan();
      ok(beams.every(b => R.get(b.id) === 'hide'), 'a hidden beam stays hidden in the cutaway: ' + beams.map(b => R.get(b.id)));
      ok(typeof R.get(col.id) === 'number', 'a column is cut like before: ' + R.get(col.id));
    } finally {
      V3.cam = saved.cam;
      V3.ctl = saved.ctl;
      V3.inited = false;
      S.x.cut = { mode: 'off', h: 400 };
    }
    // the levels above (3D «все этажи»): their beams are hidden by the same switch, their columns are not
    const L = LV();
    const lv2 = { id: 7, n: 'Этаж 2', z: 3000, h: 3000, top: -60, slab: 200 };
    L.list.push(lv2);
    const up = {
      beam: { id: 9201, type: 'beam', a: P(0, 500), b: P(4000, 500), w: 250, h: 400, zt: 2700, mat: 'rc', layer: 'Конструкции' },
      col: { id: 9202, type: 'col', p: P(100, 100), rot: 0, shape: 'rect', w: 300, d: 300, h: 2700, z: 0, mat: 'rc', layer: 'Конструкции' }
    };
    L.ents[7] = Object.values(up);
    const mk = () => ({ obj: { visible: true, userData: {}, parent: null, position: { z: 0 } }, lv: 7, key: 'x' });
    const savedObjs = V3.objs;
    V3.objs = new Map(Object.values(up).map(e => [e.id, mk()]));
    V3.inited = true;
    try {
      topCfg().beam = true;
      applyCut(null);
      ok(!V3.objs.get(9201).obj.visible, 'the beam of the level above is hidden');
      ok(V3.objs.get(9202).obj.visible, 'the column of the level above stays');
      topCfg().beam = false;
      applyCut(null);
    } finally {
      V3.objs = savedObjs;
      V3.inited = false;
      L.list.pop();
      delete L.ents[7];
    }
    S.x.top = {};
    S.ents.length = 0;
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack || e.message);
  }
}, 0);
