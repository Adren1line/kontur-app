// The mechanism of a socket from the library (so1): the sizes of the model (71 / 42 / 30 / 12, the plate 55,5, GOST 7396.1-89 C2a), its place in a block of 1–5 posts across and upright
// (the step 71, sockets straight at any turn of the block), the support in the plane of the finish, the screws in the posts of the box, no part in the walls of the box; the window of the
// frame round the plate; the depth of the box; the version in the specification.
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
    const models = baker.findModels(path.join(ROOT, 'models', 'src', 'electrical')).filter(k => /^(backbox|mech)/.test(k.json.type));
    const inject = t => models.filter(x => x.json.type.startsWith(t)).forEach(x => libModelInject(x.json.id, kmbDecode(ab(baker.buildModel(x.dir, x.json).kmb))));
    S.ents.length = 0;
    S.wtypes.push({ id: 'wt_so1', kind: 'layers', layers: [{ m: 'Газобетон D500', th: 200 }], name: 'Газобетон 200', auto: false });
    const w = addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th: 200, h: 2700, z: 0, wt: 'wt_so1', layer: 'Стены' });
    const dev = (mods, orient, o = {}, side = 1) => {
      const e = addEnt({ type: 'dev', kind: 'sock1', p: P(2000, side * 100), rot: 0, z: 600, group: 1, layer: 'Электрика', blk: { posts: mods.length, orient, series: SERIES[0], col: 'белый', mods, box: 'auto', ...o } });
      uiHooks.onChanged();
      documentState.docVer++;
      ok(e.host === w.id, 'on the wall');
      return e;
    };
    // the meshes of a block in the frame of the device (x along the wall, y into the wall): [{ tag, lod, pos }]
    sceneState.raw = true;
    const meshes = e => blkMeshes(e).raw;
    const box = L => {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const m of L) for (let i = 0; i < m.pos.length; i++) (lo[i % 3] = Math.min(lo[i % 3], m.pos[i])), (hi[i % 3] = Math.max(hi[i % 3], m.pos[i]));
      return { lo, hi };
    };
    const tag = (L, re, lod) => L.filter(m => re.test(m.tag || '') && (lod === undefined || (m.lod || '') === lod));
    // while the model is loading: the plain socket, always drawn
    const e0 = dev(['s'], 'h');
    const k0 = XT.dev.k3tail(e0);
    let L = meshes(e0);
    ok(tag(L, /^Механизм: розетка/, '').length && !tag(L, /^Розетка:/).length, 'the stand-in before the model is loaded');
    inject('mech');
    inject('backbox');
    ok(XT.dev.k3tail(e0) !== k0, 'the 3D is built again when the model comes');
    // the record and the sizes
    const rec = mechRec('s');
    ok(rec && rec.id === 'atlas-socket' && rec.tris <= 8100, 'the record, triangles ' + (rec && rec.tris));
    ok(['sc', 's32'].every(k => mechRec(k) === rec) && !['su', 'sw1', 'rj', 'tv', 'dim', 'blank'].some(k => mechRec(k) === rec), 'only the power sockets');
    L = meshes(e0);
    ok(tag(L, /^Розетка:|^Суппорт/).every(m => m.lod === 'n') && tag(L, /^Механизм: розетка/).every(m => m.lod === 'f'), 'near — the model, from afar — the stand-in');
    const all = box(tag(L, /^Розетка:|^Суппорт/)),
      sup = box(tag(L, /^Суппорт/)),
      cov = box(tag(L, /накладка/)),
      hole = box(tag(L, /гнездо/));
    near(all.hi[0] - all.lo[0], 71, 0.1, 'the support is 71 wide');
    near(all.hi[2] - all.lo[2], 71, 0.1, 'and high');
    near(all.hi[1] - all.lo[1], 42, 0.1, 'the depth');
    near(all.hi[1], 30, 0.1, 'behind the finish');
    near(all.lo[1], -12, 0.1, 'out of the finish');
    // the plate itself lies on the finish; its springs go into the box
    const flat = tag(L, /^Суппорт/).flatMap(m => Array.from({ length: m.pos.length / 3 }, (_, i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]])).filter(p => Math.max(Math.abs(p[0]), Math.abs(p[2] - 600)) > 32);
    ok(flat.every(p => p[1] <= 0.01 && p[1] >= -1.51), 'the support lies on the finish');
    near((cov.hi[0] - cov.lo[0]) / 2, 27.95, 0.02, 'the plate 55,5 with its side ribs');
    ok(hole.hi[0] - hole.lo[0] <= 42.1, 'the well');
    // GOST: the floor of the well 17,5 below the face, the holes at 19 mm, the earth contacts 14,5 (−0,5) from the axis
    const pts = re => tag(L, re).flatMap(m => Array.from({ length: m.pos.length / 3 }, (_, i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2] - 600]));
    ok(pts(/гнездо/).some(p => Math.abs(p[1] - 5.5) < 0.05 && Math.hypot(p[0], p[2]) > 18.5), 'the floor of the well at 17,5');
    const sl = pts(/гильзы/);
    near(sl.filter(p => p[0] > 0).reduce((s, p) => s + p[0], 0) / sl.filter(p => p[0] > 0).length, 9.5, 0.2, 'the contacts at 19 mm');
    const er = pts(/заземляющие/).filter(p => p[1] < 5);
    const rest = Math.min(...er.map(p => Math.abs(p[2])));
    ok(rest >= 14 && rest <= 14.5, 'the earth contact from the axis: ' + rest);
    ok(pts(/винт накладки/).every(p => p[2] < -5.5), 'the screw is under the centre: the socket stands straight');
    // blocks: the step, the direction, straight sockets, the boxes and the screws at the same places
    for (const orient of ['h', 'v'])
      for (const n of [1, 2, 3, 4, 5]) {
        const e = dev(Array(n).fill('s'), orient),
          M = meshes(e),
          B = boxLayout(e);
        const sc = tag(M, /винт накладки/).flatMap(m => Array.from({ length: m.pos.length / 3 }, (_, i) => [m.pos[i * 3], m.pos[i * 3 + 2] - 600]));
        const at = new Set();
        for (const [x, z] of sc) {
          const i = B.posts.findIndex(p => Math.hypot(x - p.x, z + 8.7 - (p.z - 600)) < 3);
          ok(i >= 0, `${n}${orient}: the screw 8,7 under the centre of a post, ${x} ${z}`);
          at.add(i);
        }
        ok(at.size === n, `${n}${orient}: a socket in every post`);
        const b = box(tag(M, /^Суппорт/)),
          long = 71 * n;
        near(b.hi[0] - b.lo[0], orient === 'h' ? long : 71, 0.1, n + orient + ' width');
        near(b.hi[2] - b.lo[2], orient === 'v' ? long : 71, 0.1, n + orient + ' height');
        // the screws of the support go into the posts of the box: 60 mm apart
        const ms = tag(M, /винты крепления/).flatMap(m => Array.from({ length: m.pos.length / 3 }, (_, i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]])).filter(p => p[1] > 1);
        ok(ms.every(p => B.posts.some(q => Math.abs(Math.abs(p[0] - q.x) - 30) < 1.3 && Math.abs(p[2] - q.z) < 1.3)), n + orient + ': the screws at 30 mm from the centre');
        // the part in the box: inside its walls (Ø60), over its floor, out of the posts of the screws (Ø5,4)
        const rear = tag(M, /корпус механизма|клеммы|лапки|винты лапок|^Суппорт/).flatMap(m => Array.from({ length: m.pos.length / 3 }, (_, i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]])).filter(p => p[1] > 0.05);
        for (const p of rear) {
          const q = B.posts.reduce((a, c) => (Math.hypot(p[0] - a.x, p[2] - a.z) < Math.hypot(p[0] - c.x, p[2] - c.z) ? a : c)),
            u = p[0] - q.x,
            v = p[2] - q.z;
          ok(Math.hypot(u, v) < B.rec.meta.dIn / 2 && p[1] < B.rec.meta.dep, `${n}${orient}: inside the box ${p}`);
          ok([[30, 0], [-30, 0], [0, 30], [0, -30]].every(c => Math.hypot(u - c[0], v - c[1]) > 2.69), `${n}${orient}: clear of the posts of the screws ${p}`);
        }
      }
    // the other side of the wall, a surface mounted block: no part behind the finish
    near(box(tag(meshes(dev(['s'], 'h', {}, -1)), /^Розетка:|^Суппорт/)).hi[1], 30, 0.1, 'the other face of the wall');
    const sf = tag(meshes(dev(['s'], 'h', { box: 'none' })), /корпус механизма|лапки|клеммы|^Суппорт/);
    ok(!sf.length, 'a surface mounted block has no part in the wall');
    // the frame: its window goes round the plate without an overlap (the other mechanisms and the frames — the test 1910)
    const mix = meshes(dev(['s', 'sw1', 'rj'], 'h')),
      fr = tag(mix, /^Рамка/).flatMap(m => Array.from({ length: m.pos.length / 3 }, (_, i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2] - 600]));
    const win = x => Math.min(...fr.filter(p => Math.abs(p[1]) < 0.01 && Math.abs(p[2]) < 5 && p[0] > x).map(p => p[0] - x));
    near(win(-71), 28.2, 0.02, 'the window round the socket');
    near(win(0), 28.2, 0.02, 'the same window round a switch');
    // ArtGallery has its own mechanisms and frame of the library (test 1930)
    const gal = meshes(dev(['s', 'sw1', 'rj'], 'h', { series: SERIES[1] }));
    ok(gal.length, 'ArtGallery is drawn');
    ok(tag(meshes(dev(['sc'], 'h')), /IP44/, '').length, 'the cover IP44 stays on the new socket');
    // the flush series: deeper, but not through the bottom of the box
    const fl = box(tag(meshes(dev(['s'], 'h', { series: SERIES[2] })), /^Розетка:|^Суппорт/));
    ok(fl.hi[1] < 40 && fl.lo[1] > -3, 'flush: ' + fl.lo[1] + ' … ' + fl.hi[1]);
    // the depth of the box
    const iss = e => {
      const r = [];
      mechDepthIssues(e, (a, lvl, t) => r.push([lvl, t]));
      return r;
    };
    const e1 = dev(['s', 'sw1'], 'h'),
      bx = devBackbox(e1).meta;
    ok(!iss(e1).length, 'a box 40 deep is enough: 10 mm for the wires');
    const d0 = bx.dep;
    bx.dep = 35;
    ok(iss(e1).length === 1 && iss(e1)[0][0] === 'warn' && /5 мм/.test(iss(e1)[0][1]), 'little place for the wires: ' + iss(e1));
    bx.dep = 25;
    ok(iss(e1)[0][0] === 'bad' && /не помещается/.test(iss(e1)[0][1]), 'does not fit');
    ok(!iss(dev(['blank'], 'h')).length, 'a blank plate has nothing in the box');
    bx.dep = 37.5;
    ok(!iss(e1).length, 'screw terminals: 30 + 7');
    e1.blk.term = '43S';
    ok(iss(e1).length === 1, 'quick terminals: 31 + 7');
    bx.dep = d0;
    // the specification: the names as before, the article only when the version is chosen
    const spec = e => {
      const rows = {};
      XT.dev.spec(e, (t, k, init, f) => f((rows[k] = rows[k] || { ...init, q: 0, ids: [] })));
      return Object.values(rows).map(r => r.name + ' × ' + r.q);
    };
    const e2 = dev(['s', 's'], 'h');
    ok(spec(e2).includes('Розетка 2К+З · Schneider AtlasDesign, белый × 2'), spec(e2).join('; '));
    for (const [t, col, art] of [['43', 'белый', 'ATN000143'], ['43S', 'мокко', 'ATN000643S'], ['45', 'карбон', 'ATN001045'], ['43', 'антрацит', 'ATN00••43']]) {
      e2.blk.term = t;
      e2.blk.col = col;
      ok(spec(e2).includes(`Розетка 2К+З · Schneider AtlasDesign, ${col}, ${art} × 2`), spec(e2).join('; '));
    }
    ok(/blk\.term/.test(blkPanel(e2)) && /ATN00••43S/.test(blkPanel(e2)), 'the field of the version');
    e2.blk.series = SERIES[1];
    ok(/GAL00••43S/.test(blkPanel(e2)) && !spec(e2).some(s => /ATN/.test(s)), 'ArtGallery: its own articles');
    e2.blk.series = SERIES[2];
    ok(!/blk\.term/.test(blkPanel(e2)) && /форма по AtlasDesign/.test(blkPanel(e2)) && !spec(e2).some(s => /ATN/.test(s)), 'another series: the remark, no article');
    console.log('ALL OK so1 mechanism library');
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
})();
