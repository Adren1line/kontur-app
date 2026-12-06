// fv1: «Потолок» in 3D hides everything over the rooms by its three switches: «Крыша» (roof of every kind), «Чистовой потолок»
// (every kind of ceiling), «Перекрытие» (every slab over the level: a «Плита потолка» at any height — the room height is not the level
// one — and any slab at the ceiling mark, of this level and of the levels above); the floor slab of the level is never hidden; the
// switches are independent; the counter «скрыто N из 4» (since fw1 the fourth switch is «Ригели»: test 1051) matches what is hidden; what is hidden is not picked.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    S.ceil = 2700;
    S.x.top = {};
    documentState.docVer++;
    const box = (x, y, w, h) => [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)];
    const slab = (z, role, x = 0) =>
      addEnt({ type: 'slab', pts: box(x, 0, 5000, 4000), th: 200, z, ...(role ? { role } : {}), layer: 'Перекрытия' });
    const floor = slab(-60);
    const floor2 = slab(0, null, 6000); // a floor slab at ±0 stays a floor slab
    const ceilLow = slab(2600, 'ceil'); // «Плита потолка» of a low room: its top is under the level's ceiling mark
    const ceilHigh = slab(3300, 'ceil');
    const plainTop = slab(2900); // a slab without a role at the ceiling mark
    const plainEdge = slab(2640); // exactly on the threshold (ceiling − 60)
    const roofs = ['gable', 'hip', 'shed', 'flat'].map(kind =>
      addEnt({ type: 'roof', pts: box(0, 0, 5000, 4000), kind, slope: kind === 'flat' ? 0 : 30, ridge: 'along', ov: 400, th: 200, z: 3000, layer: 'Кровля' })
    );
    const ceils = ['gkl', 'stretch', 'slab'].map(kind =>
      addEnt({ type: 'ceil', kind, pts: box(0, 0, 5000, 4000), z: 2400, gap: 300, sys: 'П112', layers: 1, sheet: 'ГКЛ', stepB: 1000, stepC: 500, stepH: 900, layer: 'Потолки' })
    );
    const slabsTop = [ceilLow, ceilHigh, plainTop, plainEdge];
    const hidden = () => {
      const R = cutPlan();
      return new Set([...R].filter(([, v]) => v === 'hide').map(([id]) => id));
    };
    const only = (set, list, name) => {
      for (const e of list) ok(set.has(e.id), `${name}: ${e.type} ${e.role || e.kind || ''} z=${e.z} must be hidden`);
    };
    const none = (set, list, name) => {
      for (const e of list) ok(!set.has(e.id), `${name}: ${e.type} ${e.role || e.kind || ''} z=${e.z} must stay visible`);
    };
    ok(typeof V3 === 'object', 'V3');
    V3.inited = false; // only the switches «Потолок», not the cutaway of walls
    // nothing is switched off: everything shows
    let h = hidden();
    ok(h.size === 0, 'nothing hidden without switches: ' + h.size);
    // roofs
    topCfg().roof = true;
    h = hidden();
    only(h, roofs, 'roof');
    none(h, [...ceils, ...slabsTop, floor, floor2], 'roof switch');
    topCfg().roof = false;
    // finished ceilings of every kind
    topCfg().ceil = true;
    h = hidden();
    only(h, ceils, 'ceil');
    none(h, [...roofs, ...slabsTop, floor, floor2], 'ceil switch');
    topCfg().ceil = false;
    // slabs over the level: every role and height, never the floor of the level
    topCfg().slab = true;
    h = hidden();
    only(h, slabsTop, 'slab');
    none(h, [...roofs, ...ceils, floor, floor2], 'slab switch');
    // all three: the counter and the set
    topCfg().roof = topCfg().ceil = true;
    h = hidden();
    only(h, [...roofs, ...ceils, ...slabsTop], 'all');
    none(h, [floor, floor2], 'all');
    ok(h.size === roofs.length + ceils.length + slabsTop.length, 'only the three kinds are hidden: ' + h.size);
    topLabels();
    const lab = document.querySelector('#v3top');
    if (lab) ok(/скрыто 3 из 4/.test(lab.textContent), 'counter: ' + lab.textContent);
    // a switch comes back
    topCfg().slab = false;
    h = hidden();
    none(h, slabsTop, 'slab switch off');
    only(h, [...roofs, ...ceils], 'others stay hidden');
    topCfg().slab = true;

    // the levels above (3D «все этажи»): their roof, ceilings and slabs are over the rooms too, the floor of the lower level is not
    const L = LV();
    const lv2 = { id: 7, n: 'Этаж 2', z: 3000, h: 3000, top: -60, slab: 200 };
    L.list.push(lv2);
    const up = {
      roof: { id: 9001, type: 'roof', kind: 'gable', pts: box(0, 0, 5000, 4000), slope: 30, th: 200, z: 3000, layer: 'Кровля' },
      ceil: { id: 9002, type: 'ceil', kind: 'gkl', pts: box(0, 0, 5000, 4000), z: 2400, layer: 'Потолки' },
      slabLow: { id: 9003, type: 'slab', pts: box(0, 0, 5000, 4000), th: 200, z: 2400, role: 'ceil', layer: 'Перекрытия' },
      floor: { id: 9004, type: 'slab', pts: box(0, 0, 5000, 4000), th: 200, z: -60, layer: 'Перекрытия' }
    };
    L.ents[7] = Object.values(up);
    const mk = () => ({ obj: { visible: true, userData: {}, parent: null, position: { z: 0 } }, lv: 7, key: 'x' });
    const saved = V3.objs;
    V3.objs = new Map(Object.values(up).map(e => [e.id, mk()]));
    V3.inited = true;
    try {
      const prev = V3.cutLbl;
      applyCut(null);
      const vis = id => V3.objs.get(id).obj.visible;
      ok(!vis(9001) && !vis(9002) && !vis(9003), 'upper level: roof, ceiling and slab hidden');
      ok(vis(9004), 'upper level: its floor slab stays (it is a floor, not a cover)');
      topCfg().roof = topCfg().ceil = topCfg().slab = false;
      applyCut(null);
    } finally {
      V3.objs = saved;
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
