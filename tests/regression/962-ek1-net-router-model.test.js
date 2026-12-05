// Model of the owner instead of the drawn Wi-Fi router (batch ek1, archive el2 «modem»): a router with four antennas. The router models of the catalogue with four antennas are drawn by it,
// the six-antenna ones stay drawn by the program (no model); the catalogue sizes, the radio parameters, the specification and the checks do not change; until the model is loaded a plain block stands.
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
    S.ents.length = 0;
    documentState.docVer++;
    ensureLayer('Слаботочка');
    const put = (kind, x, y, model, extra = {}) => {
      const e = { ...netDefaults(kind, model), p: P(x, y), rot: 0, mount: kind === 'ap' ? 'ceil' : 'wall', z: kind === 'ap' ? 2600 : 1500, ...extra };
      e.id = S.nextId++;
      S.ents.push(e);
      documentState.docVer++;
      return e;
    };
    const draw = e => {
      const mb = MB();
      netParts(mb, e);
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      let tris = 0;
      const tags = new Set();
      for (const m of mb.meshes()) {
        tags.add(m.tag);
        tris += (m.idx || m.index || m.pos).length / 3;
        for (let i = 0; i < m.pos.length; i += 3) for (let a = 0; a < 3; a++) (lo[a] = Math.min(lo[a], m.pos[i + a])), (hi[a] = Math.max(hi[a], m.pos[i + a]));
      }
      return { lo, hi, tris, tags: [...tags] };
    };
    // the record
    const rec = libModelInfo('net-router-4ant');
    ok(rec && rec.section === 'network' && rec.type === 'router' && rec.brand === '—' && rec.art === 'уточнить', 'the record: no brand on the model, the article is not invented');
    ok(rec.meta.ant === 4 && rec.parts.join() === 'body', 'four antennas, one part');
    ok(rec.tris < 40000 && libModelsOf('network', 'router').length === 1, 'one router model, ' + rec.tris + ' triangles');
    ok((netRouterModel({ ant: 4 }) || {}).id === 'net-router-4ant' && !netRouterModel({ ant: 6 }) && !netRouterModel({ ant: 2 }), 'the model by the number of antennas');
    const A = put('router', 0, 0, 'rt-ac1200', { mount: 'desk', z: 1100 });
    const B = put('router', 3000, 0, 'rt-ax3000', { mount: 'wall', z: 1900 });
    const C = put('router', 6000, 0, 'rt-axe5400', { mount: 'desk', z: 1100 });
    const specBefore = JSON.stringify(specRowsPriced().filter(r => /Сеть|Wi-Fi/.test(r.sec)).map(r => [r.sec, r.name, r.q]));
    ok(/Роутер/.test(specBefore), 'the specification has the routers: ' + specBefore.slice(0, 200));
    const radio = e => JSON.stringify([netBands(e), netEirp(e), netReach(e, 5), netModel(e).w, netModel(e).h, netModel(e).d, netModel(e).ant]);
    const R0 = [A, B, C].map(radio);
    const valBefore = JSON.stringify(validate().map(i => [i.id, i.lvl, i.msg]));
    // before loading: a plain block of the catalogue size, no antennas
    let r = draw(A);
    near(r.hi[0] - r.lo[0], 230, 0.01, 'stub width = catalogue width');
    near(r.hi[1] - r.lo[1], 150, 0.01, 'stub depth');
    near(r.hi[2] - r.lo[2], 32, 0.01, 'stub height');
    ok(r.tris < 100 && !r.tags.includes('Антенны'), 'no old antennas or LEDs are drawn: ' + r.tags.join('|'));
    r = draw(C);
    ok(r.tags.includes('Антенны') && r.tris > 100, 'the six-antenna router is drawn by the program as before');
    // loaded
    ok(netModelsKey() === '0', 'key before: ' + netModelsKey());
    load('net-router-4ant');
    ok(netModelsKey() === '1', 'key after');
    const k = 230 / 263.3;
    r = draw(A);
    ok(r.tris > 10000 && r.tags.every(t => /^Роутер: /.test(t)), 'the model: ' + r.tris + ' ' + r.tags.join('|'));
    near(r.hi[0] - r.lo[0], 343 * k, 1.5, 'desk router: width with the side antennas');
    near((r.hi[0] + r.lo[0]) / 2, 0, 0.6, 'centred across');
    near((r.hi[1] + r.lo[1]) / 2 + 20.05 * k, 0, 1.5, 'body centred on the point of the router (the antennas stick out to the back)');
    near(r.lo[2], 1100 - 16, 0.01, 'the feet stand on the bottom of the catalogue box');
    near(r.hi[2], 1100 - 16 + 221.65 * k, 0.5, 'height with the antennas');
    // on the wall: the tips of the back antennas touch the wall plane y = 0, the whole router is in the room
    r = draw(B);
    near(r.lo[1], 0, 0.01, 'wall router touches the wall with the antennas');
    ok(r.hi[1] > 150, 'the router is in the room');
    near(r.hi[0] - r.lo[0], 343 * (240 / 263.3), 1.5, 'AX3000 width');
    // the six-antenna router is still drawn by the program
    r = draw(C);
    ok(r.tags.includes('Антенны'), 'six antennas: the program graphics');
    // nothing but the picture changed
    ok(JSON.stringify([A, B, C].map(radio)) === JSON.stringify(R0), 'the catalogue sizes and the radio parameters did not change');
    ok(JSON.stringify(specRowsPriced().filter(r => /Сеть|Wi-Fi/.test(r.sec)).map(r => [r.sec, r.name, r.q])) === specBefore, 'the specification did not change');
    ok(JSON.stringify(validate().map(i => [i.id, i.lvl, i.msg])) === valBefore, 'the checks did not change');
    ok(XT.net.k3(A)[6] === '1' && XT.net.k3(C)[6] === '1', 'the 3D key of a router includes the load of the models');
    ok(build3(A) && build3(B), 'an old project builds its routers');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
