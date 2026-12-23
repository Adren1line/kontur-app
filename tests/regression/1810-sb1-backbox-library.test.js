// Backboxes from the library (sb1): the records, the choice by the wall, the block of posts (joints), one model for every post, the old values of blk.box,
// the rows of the specification.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 300));
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    for (const x of baker.findModels(path.join(ROOT, 'models', 'src', 'electrical')).filter(k => /^backbox/.test(k.json.type)))
      libModelInject(x.json.id, kmbDecode(ab(baker.buildModel(x.dir, x.json).kmb)));
    // the records by the sizes of the maker
    const R = k => backboxRec(k);
    for (const [k, dIn, dep, niche, nd] of [['ku1103', 60, 40, 64, 42], ['ku1104', 60, 60, 64, 62], ['ku1101', 64, 40, 68, 42], ['ku1102', 64, 60, 68, 62]]) {
      const m = R(k).meta;
      ok(m.dIn === dIn && m.dep === dep && m.niche === niche && m.nicheDep === nd && m.pitch === 71 && m.wall === 'solid', k + ' sizes');
      near(R(k).bbox[1], -dep, 0.1, k + ' depth of the model');
      near(R(k).bbox[4], 0, 0.1, k + ' the rim in the plane of the wall');
    }
    ok(R('gkl').type === 'backboxh' && R('gkl').meta.wall === 'hollow' && /временно/.test(R('gkl').name), 'the hollow wall has its own record');
    ok(R('gkl').tris === R('ku1103').tris, 'the same geometry for now');
    ok(R('ku1103').tris < 7000, 'triangles ' + R('ku1103').tris);
    near(R('ku1103').bbox[5], 39.05, 0.1, 'the wide tunnel');
    near(R('ku1103').bbox[2], -42.6, 0.1, 'the narrow tunnel');
    // the choice by the wall
    window.__legacySample = false;
    S.ents.length = 0;
    const addT = t => {
      if (!S.wtypes.some(x => x.id === t.id)) S.wtypes.push(t);
    };
    addT({ id: 'wt_sb1a', kind: 'layers', layers: [{ m: 'Газобетон D500', th: 200 }], name: 'Газобетон 200', auto: false });
    addT({ id: 'wt_sb1k', kind: 'knauf', sys: 'С111', prof: 100, step: 600, sa: 'ГКЛ', sb: 'ГКЛ', ins: false, auto: true });
    const w = addEnt({ type: 'wall', a: P(0, 0), b: P(4000, 0), th: 200, h: 2700, z: 0, wt: 'wt_sb1a', layer: 'Стены' });
    const wk = addEnt({ type: 'wall', a: P(0, 3000), b: P(4000, 3000), th: 125, h: 2700, z: 0, wt: 'wt_sb1k', layer: 'Стены' });
    documentState.docVer++;
    const dev = (n, orient, x = 2000, box = 'auto', wall = w, side = 1) => {
      const wi = wallInfo(wall);
      const p = P(x, wall.a.y + (wi.n.y * side * wall.th) / 2);
      const e = addEnt({ type: 'dev', kind: 'sock1', p, rot: 0, z: 600, host: wall.id, group: 1, blk: { posts: n, orient, series: SERIES[0], mods: Array(n).fill('s'), box, col: 'белый' } });
      uiHooks.onChanged();
      return e;
    };
    const e3 = dev(3, 'h');
    ok(devBackbox(e3).meta.mark === 'ku1103', 'aerated concrete: KU1103');
    ok(devBackbox(dev(1, 'h', 1000, 'auto', wk)).meta.mark === 'gkl', 'plasterboard: the box for hollow walls');
    ok(devBackbox({ ...e3, blk: { ...e3.blk, box: 'none' } }) === null, 'a surface mounted block has no box');
    ok(devBackbox({ ...e3, blk: { ...e3.blk, box: 'deep' } }).meta.mark === 'ku1104', 'the old «deep»');
    ok(boxMarkOf('brick') === 'auto' && boxMarkOf('conc') === 'auto' && boxMarkOf('gkl') === 'gkl', 'the old kinds by the wall');
    // joints: the free sides are cut, the joined ones hold the locks and the tunnels at 71 mm
    const tags = e => {
      const mb = MB();
      putBackboxes(mb, e);
      const n = {};
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const m of mb.meshes()) {
        n[m.tag] = 1;
        for (let i = 0; i < m.pos.length; i++) (lo[i % 3] = Math.min(lo[i % 3], m.pos[i])), (hi[i % 3] = Math.max(hi[i % 3], m.pos[i]));
      }
      return { n, lo, hi };
    };
    const one = tags(dev(1, 'h', 500));
    ok(!Object.keys(one.n).some(t => /замок|туннель/.test(t)), 'a single box: no locks and tunnels: ' + Object.keys(one.n));
    near(one.hi[0] - one.lo[0], 65, 0.6, 'single width');
    near(one.hi[1], 40, 0.1, 'goes into the wall');
    for (const n of [2, 3, 5]) {
      const h = tags(dev(n, 'h', 2000)), v = tags(dev(n, 'v', 3000));
      near(h.hi[0] - h.lo[0], 65 + 71 * (n - 1), 0.6, n + ' posts, horizontal');
      near(h.hi[2] - h.lo[2], 65, 0.6, n + ' posts, height');
      near(v.hi[2] - v.lo[2], 65 + 71 * (n - 1), 0.6, n + ' posts, upright');
      ok(Object.keys(h.n).filter(t => /замок|туннель/.test(t)).length === 4, 'both halves of the lock and both tunnels');
    }
    const L = boxLayout(e3);
    ok(!L.posts[0].up && L.posts[0].down && L.posts[1].up && L.posts[1].down && !L.posts[2].down, 'joints of three posts');
    // the specification: pieces by the article
    const rows = {};
    XT.dev.spec(e3, (t, k, init, f) => f((rows[k] = rows[k] || { ...init, q: 0, ids: [] })));
    const row = Object.values(rows).find(r => /^Подрозетник/.test(r.name));
    ok(row && row.q === 3 && row.name === devBackbox(e3).name, 'three boxes of the article: ' + JSON.stringify(row));
    console.log('ALL OK sb1 backbox library');
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
})();
