// Models of the armature of the collector node (type mfarm: Neptun electric valve PROFI ½″ / ¾″, Neptun Base module and sensor, the parts of the inlet chain from
// the archive of fittings): the records of the database (kind, thread by the bore, ports a / b on the ends), the length of an in-line part from the record (not from
// the geometry: the layout is the same before and after the load), the choice of the size by the thread of the line, the controller of the leak variant with the size
// of the model, the sensor on the floor, the bill of materials unchanged, an old project (no new fields) builds without the models, no procedural graphics of the
// replaced parts (the stub is a plain cylinder).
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
    const recs = libModelsOf('plumbing', 'mfarm');
    ok(recs.length === 15, 'fifteen records of the armature (the safety valve is a record of mfrdc now): ' + recs.length);
    const R = id => recs.find(r => r.id === id);
    // --- 1. the records
    const kinds = {};
    for (const r of recs) kinds[r.meta.kind] = (kinds[r.meta.kind] || 0) + 1;
    ok(
      kinds.evalve === 2 &&
        kinds.check === 3 &&
        kinds.filter === 3 &&
        kinds.meter === 1 &&
        kinds.pump === 1 &&
        kinds.flush === 1 &&
        kinds.gauge === 1 &&
        kinds.air === 1 &&
        kinds.ctrl === 1 &&
        kinds.leaksens === 1,
      'kinds: ' + JSON.stringify(kinds)
    );
    ok(
      R('neptun-profi-12').meta.thr === '1/2″' &&
        R('neptun-profi-34').meta.thr === '3/4″' &&
        R('arm-check-1').meta.thr === '1″',
      'threads by the bore'
    );
    for (const id of [
      'neptun-profi-12',
      'neptun-profi-34',
      'arm-check-1',
      'arm-check-34',
      'arm-check-12',
      'arm-filter-1',
      'arm-filter-34',
      'arm-filter-12',
      'arm-meter-12',
      'arm-pump-1',
      'arm-flush-34'
    ]) {
      const r = R(id);
      const a = r.ports.find(p => p.id === 'a'),
        b = r.ports.find(p => p.id === 'b');
      ok(a && b && a.p.every(v => Math.abs(v) < 0.01), id + ': port a at the origin');
      near(b.p[0], r.meta.len, 0.06, id + ': port b at the length');
      ok(
        Math.abs(b.p[1]) < 0.06 && Math.abs(b.p[2]) < 0.06 && a.dir[0] === -1 && b.dir[0] === 1,
        id + ': ports on the axis, a to −x, b to +x'
      );
    }
    near(R('neptun-profi-12').meta.len, 67.5, 0.01, 'PROFI ½″ length');
    near(R('neptun-profi-34').meta.len, 76, 0.01, 'PROFI ¾″ length');
    for (const id of ['arm-gauge', 'arm-air-12'])
      ok(
        R(id).ports[0].id === 'a' && R(id).ports[0].dir[2] === -1 && R(id).ports[0].p.every(v => Math.abs(v) < 0.01),
        id + ': one port at the origin, down'
      );
    ok(
      R('neptun-base-ctrl').meta.w === 115 &&
        R('neptun-base-ctrl').meta.h === 108 &&
        R('neptun-base-ctrl').meta.d === 40,
      'module 115 × 108 × 40'
    );
    // the model stands as the record says: the box of the geometry
    const bb = id => R(id).bbox;
    ok(
      bb('neptun-profi-12')[5] > 100 && bb('neptun-profi-12')[3] > 100,
      'the actuator is on top of the valve and beyond its outlet'
    );
    near(bb('neptun-base-ctrl')[1], 0, 0.1, 'module: the back on y = 0');
    ok(
      Math.abs(bb('neptun-base-ctrl')[0] + 57.5) < 0.2 &&
        Math.abs(bb('neptun-base-ctrl')[4] - 40) < 0.2 &&
        Math.abs(bb('neptun-base-ctrl')[5] - 108) < 0.2,
      'module: centred, 40 deep, 108 high: ' + bb('neptun-base-ctrl')
    );
    ok(bb('neptun-base-sens')[2] > -30 && bb('neptun-base-sens')[5] < 15, 'the sensor is flat on the floor');
    ok(R('arm-gauge').bbox[5] > 60 && R('arm-gauge').bbox[2] < 20, 'gauge stands along +z');
    // --- 2. the choice of the size by the thread; the length from the record
    near(mfArmGeo('evalve', MF_DNR['1/2″'], MF_DNR).len, 67.5, 0.01, 'valve on a ½″ line: the ½″ model');
    near(mfArmGeo('evalve', MF_DNR['3/4″'], MF_DNR).len, 76, 0.01, 'valve on a ¾″ line: the ¾″ model');
    const g1 = mfArmGeo('evalve', MF_DNR['1″'], MF_DNR);
    ok(
      g1.rec.id === 'neptun-profi-34' && g1.s > 1.2 && g1.s < 1.3,
      'valve on a 1″ line: the ¾″ model stretched to the thread'
    );
    ok(
      mfArmGeo('check', MF_DNR['1″'], MF_DNR).rec.id === 'arm-check-1' &&
        mfArmGeo('filter', MF_DNR['1/2″'], MF_DNR).rec.id === 'arm-filter-12',
      'exact thread: the record of that thread'
    );
    ok(
      mfArmGeo('meter', MF_DNR['1″'], MF_DNR).s === 1 &&
        Math.abs(mfArmGeo('meter', MF_DNR['1″'], MF_DNR).len - 262) < 0.1,
      'the meter has one size and is not stretched'
    );
    ok(
      mfArmGeo('flowm', 16.9, MF_DNR) !== null && mfArmGeo('nonexistent', 16.9, MF_DNR) === null,
      'mo1: the flow meter has a model (in-line geometry), an unknown kind has none'
    );
    near(mfLenS({ k: 'evalve' }, MF_DNR['1/2″'], 'hvs'), 67.5, 0.01, 'mfLenS takes the length from the model');
    near(mfLenS({ k: 'ball' }, 16.9, 'hvs'), 97.7, 0.15, 'the ball valve of the 1″ line: the length of the ¾″ model stretched to the line');
    near(mfLenS({ k: 'flowm' }, 16.9, 'hvs'), 53.5, 0.01, 'mo1: the flow meter takes the length from its model');
    ok(mfLenS({ k: 'cart' }, 16.9, 'hvs') === Math.round(MFC.cart.L * (0.55 + (0.45 * 16.9) / 16.9)), 'a kind without a model keeps its nominal length');
    // --- 3. the node of the leak variant before and after the load: the layout does not depend on the load
    const mk = () => {
      const e = { type: 'fix', kind: 'manifold', p: P(0, 0), rot: 0, z: 0, cfg: mfDefault('water', 'owner') };
      return e;
    };
    const e = mk();
    ok(e.cfg.ctrl.k === 'leak', 'the owner node has the leak controller');
    const sig = () => {
      const g = mfLay(e);
      return JSON.stringify([
        g.items.map(i => [i.addr, i.kind, ...(i.A || i.C || []).map(Math.round), Math.round(i.len || 0)]),
        mfPorts(e).map(p => [p.n, Math.round(p.x), Math.round(p.y), Math.round(p.z)])
      ]);
    };
    const s0 = sig();
    const spec0 = JSON.stringify(mfItems(e));
    ok(
      /Датчик протечки воды \(проводной\)/.test(spec0) && /Электрокран/.test(spec0),
      'the bill of materials has the sensor and the valves'
    );
    const g0 = mfLay(e);
    const ct = g0.items.find(i => i.kind === 'ctrl');
    ok(
      ct && ct.W === 115 && ct.H === 108 && ct.D === 40,
      'controller item has the size of the record: ' + (ct && [ct.W, ct.H, ct.D])
    );
    const build = () => {
      const mb = MB();
      mfBuild(mb, e, { ids: true });
      return mb.meshes();
    };
    const m0 = build();
    ok(m0.length > 10, 'the node builds without the models (stubs)');
    ok(
      !m0.some(m =>
        /Сервопривод электрокрана|Счётный механизм|Клеммная коробка|Электродвигатель насоса/.test(m.tag || '')
      ),
      'no procedural graphics of the replaced parts'
    );
    const k0 = mfArmKey();
    // load all the models
    for (const id of recs.map(r => r.id)) {
      const dir = path.join(ROOT, 'models', 'src', 'plumbing', 'mfarm', id);
      const json = JSON.parse(require('fs').readFileSync(path.join(dir, 'model.json'), 'utf8'));
      libModelInject(id, kmbDecode(ab(baker.buildModel(dir, json).kmb)));
    }
    ok(mfArmKey() !== k0, 'the 3D key follows the loaded models');
    const e2 = e;
    const g2 = mfLay(e2);
    const ct2 = g2.items.find(i => i.kind === 'ctrl');
    ok(
      ct2.W === 115 && ct2.H === 108 && ct2.D === 40,
      'the leak module has the size of the model: ' + [ct2.W, ct2.H, ct2.D]
    );
    const m1 = build();
    const tags = m1.map(m => m.tag || '');
    ok(
      tags.some(t => /Neptun PROFI.*электрокран@/.test(t)),
      'the electric valve is the model'
    );
    ok(
      tags.some(t => /Neptun Base: модуль управления/.test(t)),
      'the controller is the model'
    );
    ok(
      tags.some(t => /Neptun Base: датчик протечки@sens/.test(t)),
      'the sensor is on the floor'
    );
    ok(
      tags.some(t => /Счётчик воды ½″@/.test(t)) && tags.some(t => /Обратный клапан/.test(t)),
      'the meter and the check valve are models'
    );
    ok(m1.length > m0.length, 'the models add the geometry');
    // a valve stands on its place: the box of the valve meshes holds the ports of the item
    const it = g2.items.find(i => i.kind === 'comp' && i.k.k === 'evalve');
    const ms = m1.filter(m => /Neptun PROFI.*электрокран@/.test(m.tag || '') && (m.tag || '').endsWith('@' + it.addr));
    ok(ms.length > 0, 'meshes of the valve with the address of the item');
    const lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9];
    for (const m of ms)
      for (let i = 0; i < m.pos.length; i += 3)
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], m.pos[i + k]);
          hi[k] = Math.max(hi[k], m.pos[i + k]);
        }
    const B = [it.A[0] + it.d[0] * it.len, it.A[1] + it.d[1] * it.len, it.A[2] + it.d[2] * it.len];
    const inb = P2 => [0, 1, 2].every(k => P2[k] >= lo[k] - 12 && P2[k] <= hi[k] + 12);
    ok(inb(it.A) && inb(B), 'the ports of the item lie on the box of the model: ' + JSON.stringify([lo, hi, it.A, B]));
    const above = hi[2];
    ok(above > it.A[2] + 90, 'the drive is on top: ' + above + ' vs ' + it.A[2]);
    // the layout, ports and the bill of materials do not depend on the load of the models
    near(sig().length, s0.length, 0, 'the layout signature has the same size');
    ok(sig() === s0, 'the layout and ports are the same before and after the load');
    ok(JSON.stringify(mfItems(e)) === spec0, 'the bill of materials is the same');
    // an old project (no new fields): the plumber node without the leak variant builds with the models
    const eo = { type: 'fix', kind: 'manifold', p: P(0, 0), rot: 0, z: 0, cfg: mfDefault('water', 'plumber') };
    delete eo.cfg.ctrl;
    const mo = MB();
    mfBuild(mo, eo, { ids: true });
    ok(mo.meshes().length > 10, 'an old node builds');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(1);
  }
})();
