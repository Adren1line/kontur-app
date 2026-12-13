// lod1: hardware (hw) and small model details (det) are near-only and are cut into cells of 1500 mm, each cell is drawn by its
// own distance (view3d/scene.js lodApply); the light build (phone) keeps det like hw; mb.det upgrades only the empty lod
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const was = meshState.lite;
    // two screws 4 m apart: hardware → lod 'n' (promoted), one cell each
    let mb = MB();
    mb.hw(true);
    mb.tag('Винт');
    mb.box(0, 0, 0, 10, 10, 10, '#aaaaaa');
    mb.box(4000, 0, 0, 4010, 10, 10, '#aaaaaa');
    mb.hw(false);
    let ms = mb.meshes();
    ok(ms.length === 2 && ms.every(m => m.lod === 'n' && m.lodC && m.hw), 'hardware is near-only, one mesh per cell: ' + JSON.stringify(ms.map(m => [m.lod, m.lodC, m.hw])));
    ok(ms.reduce((a, m) => a + m.pos.length, 0) === 2 * 36 * 3 * 1, 'no triangle is lost: ' + ms.reduce((a, m) => a + m.pos.length, 0));
    // det: an empty lod becomes 'n', an explicit 'f' stays, the sum of the triangles is kept
    mb = MB();
    mb.det(true);
    ok(mb.det() === true, 'det() tells the state');
    mb.tag('Фитинг');
    mb.box(0, 0, 0, 20, 20, 20, '#bb9955');
    mb.box(100, 0, 0, 120, 20, 20, '#bb9955');
    mb.lod('f');
    mb.tag('Заглушка');
    mb.box(0, 0, 0, 5, 5, 5, '#999999');
    mb.lod('');
    mb.det(false);
    mb.tag('Корпус');
    mb.box(0, 0, 0, 50, 50, 50, '#cccccc');
    ms = mb.meshes();
    const by = t => ms.filter(m => m.tag === t);
    ok(by('Фитинг').length === 1 && by('Фитинг')[0].lod === 'n' && by('Фитинг')[0].lodC && by('Фитинг')[0].det, 'det: lod n, a cell, det flag');
    ok(by('Заглушка')[0].lod === 'f' && !by('Заглушка')[0].lodC, 'an explicit far-only lod stays');
    ok(!by('Корпус')[0].lod && !by('Корпус')[0].lodC, 'what follows det(false) has no lod');
    // the light build keeps det and hw, drops the other near-only parts
    mb = MB();
    mb.lod('n');
    mb.tag('Мелочь');
    mb.box(0, 0, 0, 5, 5, 5, '#999999');
    mb.det(true);
    mb.tag('Фитинг');
    mb.box(0, 0, 0, 20, 20, 20, '#bb9955');
    mb.det(false);
    mb.lod('');
    meshState.lite = true;
    ms = mb.meshes();
    meshState.lite = was;
    ok(ms.length === 1 && ms[0].tag === 'Фитинг', 'the light build keeps the detail, drops the plain near-only part: ' + ms.map(m => m.tag));
    // a long run of one hardware kind is cut into several cells
    mb = MB();
    mb.hw(true);
    for (let i = 0; i < 8; i++) mb.box(i * 1000, 0, 0, i * 1000 + 10, 10, 10, '#aaaaaa');
    ms = mb.meshes();
    ok(ms.length >= 5 && ms.length <= 8, 'a row of hardware is cut into cells: ' + ms.length);
    // a small library model is put as a detail (near-only), a big one is not
    const small = { id: 't', bbox: [0, 0, 0, 40, 40, 40], parts: { body: [{ v: new Float32Array([0, 0, 0, 40, 0, 0, 0, 40, 0]), i: new Uint16Array([0, 1, 2]), col: '#888888', op: 1, tag: 'Модель' }] } };
    const big = { id: 'b', bbox: [0, 0, 0, 900, 40, 40], parts: small.parts };
    mb = MB();
    libModelPut(mb, small, ['body'], (x, y, z) => [x, y, z]);
    ok(!mb.det(), 'det is restored after a small model');
    ok(mb.meshes()[0].lod === 'n' && mb.meshes()[0].det, 'a small model is a near-only detail');
    mb = MB();
    libModelPut(mb, big, ['body'], (x, y, z) => [x, y, z]);
    ok(!mb.meshes()[0].lod, 'a big model has no lod');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack || e.message);
  }
}, 0);
