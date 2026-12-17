// v59.38: flat PVC duct system — 2 m channels and connectors, horizontal / vertical elbows, adapters to round
// (straight and angled), tees, check valves, holders
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('modern');
    changed();
    const d = S.ents.find(e => e.type === 'duct' && !e.flex);
    fieldSet(d, 'mat', PVC_MAT);
    ok(d.shape === 'rect' && d.w === 100 && d.hh === 50, 'PVC: a 50×100 channel by default');
    // a level L-shaped route 5 m + 3 m, then a drop
    d.from = null;
    d.to = null;
    d.z = 2600;
    d.pts = [P(0, 0), P(5000, 0), P(5000, 3000)];
    let r = pvcSpec(d);
    const q = re => r.filter(x => re.test(x.name)).reduce((a, x) => a + x.q, 0);
    ok(q(/^Канал ПВХ плоский 100×50, L = 2 м/) === 3 + 2, 'channels: 3 on 5 m + 2 on 3 m');
    ok(q(/^Соединитель/) === 2 + 1, 'connectors between the channels');
    ok(q(/Колено горизонтальное 90°/) === 1 && q(/вертикальное/) === 0, 'one horizontal elbow');
    // a vertical leg: the elbow turns over the narrow side
    d.pts = [P(0, 0), { x: 5000, y: 0, z: 2600 }, { x: 5000, y: 0, z: 1200 }];
    d.pts[0].z = 2600;
    r = pvcSpec(d);
    ok(q(/Колено вертикальное 90°/) === 1, 'vertical elbow');
    // the end at a ceiling diffuser Ø160: an angled adapter
    const dif = S.ents.find(e => e.type === 'dev' && e.kind === 'vdiff') || {
      id: S.nextId++,
      type: 'dev',
      kind: 'vdiff',
      p: P(0, 0),
      z: 2700,
      layer: 'Вентиляция'
    };
    if (!S.ents.includes(dif)) S.ents.push(dif);
    d.pts = [P(0, 0), P(3000, 0)];
    d.to = dif.id;
    r = pvcSpec(d);
    ok(q(/Переходник вертикальный \(угловой 90°\) ПВХ 100×50 → Ø/) === 1, 'angled adapter to a ceiling diffuser');
    d.cv = 1;
    r = pvcSpec(d);
    ok(q(/Клапан обратный ПВХ/) === 1 && q(/Держатель канала/) === 3, 'check valve and holders');
    // the specification renders with the PVC rows (no errors)
    d.to = null;
    sceneState.viewMode = 'spec';
    renderSpec();
    sceneState.viewMode = 'plan';
    // 3D: connectors on the joints
    d.pts = [P(0, 0), P(5000, 0)];
    ok(pvcJointPts(d).length === 2, 'two connectors on a 5 m run');
    ok(build3(d), '3D');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
