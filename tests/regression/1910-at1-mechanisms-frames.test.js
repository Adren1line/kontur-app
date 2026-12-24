// The mechanisms and frames AtlasDesign from the library (at1): the outline of every article (71 across, the face, the depth behind the finish), the common parts and the versions of
// the face; blocks of 1–5 posts across and upright with mixed mechanisms, the faces straight; the frames of all the series put together of three pieces (83 / 154 / 225 / 296 / 367), the
// window round the plates, the frame on the finish over the support; articles and colours in the specification; the old projects; ArtGallery as before; Aqua IP44; the depth of the box; the ports.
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
    const inject = () =>
      baker
        .findModels(path.join(ROOT, 'models', 'src', 'electrical'))
        .filter(k => /^(backbox|mech)/.test(k.json.type))
        .forEach(x => libModelInject(x.json.id, kmbDecode(ab(baker.buildModel(x.dir, x.json).kmb))));
    S.ents.length = 0;
    S.wtypes.push({ id: 'wt_at1', kind: 'layers', layers: [{ m: 'Газобетон D500', th: 200 }], name: 'Газобетон 200', auto: false });
    const w = addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th: 200, h: 2700, z: 0, wt: 'wt_at1', layer: 'Стены' });
    const dev = (mods, o = {}, kind = 'sock1') => {
      const e = addEnt({ type: 'dev', kind, p: P(2000, 100), rot: 0, z: 600, group: 1, layer: 'Электрика', blk: { posts: mods.length, orient: 'h', series: SERIES[0], col: 'белый', mods, box: 'auto', ...o } });
      uiHooks.onChanged();
      documentState.docVer++;
      ok(e.host === w.id, 'on the wall');
      return e;
    };
    sceneState.raw = true;
    const meshes = e => blkMeshes(e).raw;
    const pts = L => L.flatMap(m => Array.from({ length: m.pos.length / 3 }, (_, i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2] - 600]));
    const box = P_ => {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const p of P_) for (let i = 0; i < 3; i++) (lo[i] = Math.min(lo[i], p[i])), (hi[i] = Math.max(hi[i], p[i]));
      return { lo, hi };
    };
    const model = L => L.filter(m => m.lod === 'n'),
      frm = L => L.filter(m => /^(Рамка|Место под шаблон|Уплотнительная|Плита из|Основание:)/.test(m.tag || '')),
      mech = L => L.filter(m => !frm([m]).length && !/^Подрозетник/.test(m.tag || ''));
    // before the files are loaded: the stand-ins, always drawn; the 3D is built again when the models come
    const e0 = dev(['hdmi', 'sw3']);
    const k0 = XT.dev.k3tail(e0);
    ok(!model(meshes(e0)).length && frm(meshes(e0)).length && mech(meshes(e0)).length, 'the stand-ins while loading');
    inject();
    ok(XT.dev.k3tail(e0) !== k0, 'built again');

    // every article: the outline, the face, the depth
    const NEED = {
      11: [18, 24], 13: [18, 24], 21: [18, 24], 15: [18, 24], 61: [18, 24], 63: [18, 24], 71: [18, 24], 51: [18, 24], 53: [18, 24], 17: [18, 24], 19: [18, 24], 65: [18, 24], 73: [18, 24], 31: [18, 24],
      14: [17.8, 24], 83: [12, 26], 86: [12, 26], 81: [12, 26], 84: [12, 22], 85: [12, 26], 88: [12, 26], 90: [12, 22], 91: [12, 22], 92: [12, 22], 93: [12, 22], 89: [10.6, 21.3],
      80: [11.5, 20.5], 82: [12, 22], 33: [12.1, 26.9], 39: [12.1, 26.9], 29: [10.5, 30.2], 27: [10.5, 30.2], 30: [11.3, 27.3], 32: [11.3, 27.3], 23: [21.5, 30.5], 35: [17.9, 33.6], 38: [17, 26], 87: [29, 22], 99: [27, 22]
    };
    let seen = 0;
    const shapes = {},
      bad = new Set();
    for (const k of Object.keys(MODK)) {
      if (['s', 'sc', 's32'].includes(k)) continue;
      const V = postVersions({ series: SERIES[0], mods: [k], posts: 1 }, 0).filter(v => !/S$/.test(v[0]));
      ok(V.length, k + ' has an article');
      for (const [v] of V) {
        const L = model(mech(meshes(dev([k], { vers: { 0: v } }))));
        const b = box(pts(L));
        seen++;
        if (v === '09') {
          near(b.hi[0] - b.lo[0], 56.2, 0.1, 'the blank plate');
          near(b.hi[1] - b.lo[1], 9.1, 0.1, 'the blank plate, depth');
          continue;
        }
        const W = v === '38' ? 86 : 71; // the thermostat without a frame (th1)
        near(b.hi[0] - b.lo[0], W, 0.1, v + ' width');
        near(b.hi[2] - b.lo[2], W, 0.1, v + ' height');
        const q = NEED[v] || [12, 0];
        near(-b.lo[1], q[0], 0.15, v + ' the face');
        if (q[1]) near(b.hi[1], q[1], 0.15, v + ' behind the finish');
        const n = L.reduce((s, m) => s + m.pos.length / 9, 0);
        ok(n > 1000 && n <= 9000, v + ' triangles ' + n);
        shapes[v] = new Set(L.map(m => m.tag));
        // the part in the box is inside it: Ø60, the depth 40, out of the posts of the screws
        for (const m of L.filter(m => !/^Винты крепления/.test(m.tag)))
          for (const p of pts([m]).filter(p => p[1] > 0.05)) {
            if (!(Math.hypot(p[0], p[2]) < 30.05 && p[1] < 40)) bad.add(v + ' ' + m.tag + ' ' + p.map(c => Math.round(c * 10) / 10));
            if (![[30, 0], [-30, 0], [0, 30], [0, -30]].every(c => Math.hypot(p[0] - c[0], p[2] - c[1]) > 2.69)) bad.add(v + ' at a screw ' + m.tag + ' ' + p.map(c => Math.round(c * 10) / 10));
          }
      }
    }
    ok(!bad.size, 'out of the box (Ø60, 40 deep): ' + [...bad].slice(0, 40).join('; '));
    ok(seen === 41, 'articles: ' + seen);
    ok(shapes[13].has('Окошко подсветки') && !shapes[11].has('Окошко подсветки'), 'the light of the switch is a version');
    ok(shapes[19].has('Стрелка вверх') && !shapes[51].has('Стрелка вверх'), 'the arrows of the blinds');
    ok(shapes[83].has('Гнездо RJ45') && shapes[81].has('Гнездо RJ11') && !shapes[81].has('Гнездо RJ45') && !shapes[84].has('Модуль keystone'), 'RJ45, RJ11, an empty keystone plate');
    ok(shapes[39].has('USB C, правый: обойма') && !shapes[39].has('USB A, правый: обойма'), 'USB A+C');

    // blocks: mixed mechanisms, both ways; every face stands straight in its post, the frame goes round it
    const SIZE = [83, 154, 225, 296, 367],
      MIX = ['s', 'sw2', 'rj', 'hdmi', 'usb'];
    for (const orient of ['h', 'v'])
      for (let n = 1; n <= 5; n++) {
        const e = dev(MIX.slice(0, n), { orient }),
          L = model(meshes(e)),
          F = pts(frm(L)),
          b = box(F);
        const W = orient === 'h' ? 0 : 2,
          Hh = 2 - W;
        near(b.hi[W] - b.lo[W], SIZE[n - 1], 0.05, n + orient + ' the frame along');
        near(b.hi[Hh] - b.lo[Hh], 83, 0.05, n + orient + ' the frame across');
        near((b.hi[W] + b.lo[W]) / 2, 0, 0.05, n + orient + ' in the middle');
        near(b.hi[1], 0, 0.01, 'the frame lies on the finish');
        near(-b.lo[1], 11.8, 0.05, 'the face of the frame');
        const sup = box(pts(L.filter(m => /^Суппорт/.test(m.tag))));
        for (const i of [0, 2]) ok(sup.lo[i] > b.lo[i] + 1.8 && sup.hi[i] < b.hi[i] - 1.8, n + orient + ': the frame covers the support');
        const at = i => (orient === 'h' ? [(i - (n - 1) / 2) * 71, 0] : [0, -(i - (n - 1) / 2) * 71]);
        for (let i = 0; i < n; i++) {
          const [x, z] = at(i);
          // the window 56,4 at the face
          const fr = F.filter(p => p[1] < -10 && Math.abs(p[2] - z) < 27 && p[0] > x && p[0] < x + 40);
          near(Math.min(...fr.map(p => p[0] - x)), 28.2, 0.02, `${n}${orient} ${i}: the window`);
          const face = box(pts(L.filter(m => /^(Накладка|Розетка: накладка|Клавиша)/.test(m.tag))).filter(p => Math.abs(p[0] - x) < 30 && Math.abs(p[2] - z) < 30 && p[1] < -10));
          ok(face.hi[0] - x < 28.2 && x - face.lo[0] < 28.2 && face.hi[0] - x > 26.8, `${n}${orient} ${i}: the plate in the window`);
        }
        // the sockets of RJ45 look the same way in an upright block: the latch is over the contacts
        if (n === 5) {
          const [, z] = at(2);
          const c = box(pts(L.filter(m => /^Контакты RJ45/.test(m.tag))));
          ok(c.lo[2] > z - 12 && c.hi[2] < z + 3 && c.hi[0] - c.lo[0] < 9, orient + ': RJ45 is straight');
        }
      }
    // no gap at the joints of the pieces: the edges on their planes are shared by the neighbours
    const five = frm(model(meshes(dev(['blank', 'blank', 'blank']))));
    const edge = new Map();
    for (const m of five)
      for (let i = 0; i < m.pos.length; i += 9)
        for (let j = 0; j < 3; j++) {
          const a = [0, 1, 2].map(t => Math.round(m.pos[i + j * 3 + t] * 10)).join(),
            c = [0, 1, 2].map(t => Math.round(m.pos[i + ((j + 1) % 3) * 3 + t] * 10)).join();
          if (Math.abs(+a.split(',')[0]) < 5 && Math.abs(+c.split(',')[0]) < 5 && a !== c) edge.set([a, c].sort().join('|'), (edge.get([a, c].sort().join('|')) || 0) + 1);
        }
    ok(edge.size > 3, 'a joint in the middle of the middle post');

    // the series of the frames: the outline, the colours, the article
    const spec = e => {
      const rows = {};
      XT.dev.spec(e, (t, k, init, f) => f((rows[k] = rows[k] || { ...init, q: 0, ids: [] })));
      return Object.values(rows).map(r => r.name + ' × ' + r.q);
    };
    for (const [frame, n, L, H, col, art] of [
      ['std', 5, 367, 83, 'белый', 'ATN000105'],
      ['art', 2, 154, 83, 'белый', 'ATN200102'],
      ['aqua', 3, 225, 83, 'белый', 'ATN440103'],
      ['nature', 4, 298.7, 85.4, 'металл серебро', 'ATN312104'],
      ['antique', 3, 225, 83, 'белый', 'ATN100103'],
      ['air', 3, 225, 83, 'белый / дымчатый белый', 'ATN220103']
    ]) {
      const e = dev(Array(n).fill('blank'), { frame });
      const b = box(pts(frm(model(meshes(e)))));
      near(b.hi[0] - b.lo[0], L, 0.35, frame + ' width');
      near(b.hi[2] - b.lo[2], H, 0.05, frame + ' height');
      near(b.hi[1], 0, 0.01, frame + ' on the finish');
      const s = spec(e)[0];
      ok(s.includes(art) && s.includes(col) && s.includes(`${String(L).replace('.', ',')} × ${String(H).replace('.', ',')} мм`), frame + ': ' + s);
      ok(blkPanel(e).includes(art), frame + ' in the panel');
    }
    const issues = e => {
      const r = [];
      mechCatalogIssues(e, (a, lvl, t) => r.push([lvl, t]));
      return r;
    };
    ok(/на 3 поста/.test(issues(dev(['s', 's', 's'], { frame: 'art' }))[0][1]) && !/ATN/.test(spec(dev(['s', 's', 's'], { frame: 'art' }))[0]), 'Art has no three posts');
    ok(!issues(dev(['s', 's'], { frame: 'nature' })).length, 'nothing to say');

    // Aqua: only its own mechanisms IP44
    const aq = dev(['sc', 'swp', 'sw1', 'rj'].slice(0, 3), { frame: 'aqua', col: 'алюминий' });
    ok(issues(aq).length === 1 && /IP20/.test(issues(aq)[0][1]) && /«Выключатель 1-клавишный»\. Своих/.test(issues(aq)[0][1]), 'IP20 in the frame IP44: ' + issues(aq));
    ok(spec(aq).some(s => /ATN440346/.test(s)) && spec(aq).some(s => /Переключатель проходной IP44 .*ATN440361/.test(s)), spec(aq).join('; '));
    ok(!issues(dev(['sc', 'sw2'], { frame: 'aqua' })).length, 'the mechanisms IP44 are all right');
    ok(/механизмы IP20 в эту рамку не ставятся/.test(blkPanel(aq)), 'and in the panel');

    // a new device: the articles at once; another mechanism takes its own first one, another colour — another code
    const ne = dev([], {});
    ne.blk = defBlk('sw1');
    ok(ne.blk.vers[0] === '11' && spec(ne).includes('Выключатель 1-клавишный · Schneider AtlasDesign, белый, ATN000111 × 1'), spec(ne).join('; '));
    const put = (p, v) => (setPathX(ne, p, v), onBlockFieldSet(ne, p, v));
    put('blk.vers.0', '13S');
    ok(spec(ne).includes('Выключатель 1-клавишный с подсветкой · Schneider AtlasDesign, белый, ATN000113S × 1'), spec(ne).join('; '));
    put('blk.posts', '2');
    ok(ne.blk.mods.length === 2 && ne.blk.vers[1] === '13S', 'a new post repeats the last one');
    put('blk.mods.1', 'usb');
    ok(ne.blk.vers[1] === '33', 'the first article of the new kind');
    put('blk.vers.1', '29');
    put('blk.col', 'карбон');
    ok(spec(ne).includes('Розетка USB A+C 45 Вт · Schneider AtlasDesign, карбон, ATN001029 × 1'), spec(ne).join('; '));
    ok(meshes(ne).some(m => m.tag === 'Маркировка 1,5 A / 3 A 45 W'), 'the version is seen in 3D');
    put('blk.mods.1', 'hdmi');
    put('blk.col', 'мокко');
    ok(issues(ne).some(q => q[0] === 'info' && /мокко/.test(q[1]) && /HDMI/.test(q[1])), 'HDMI is not made in mocha: ' + issues(ne));
    put('blk.posts', '1');
    ok(!('1' in ne.blk.vers), 'the version of a removed post is forgotten');

    // an old project: no versions — the names of the mechanisms as before, nothing written to the block by drawing or by the panel
    const old = dev(['sw1', 's', 'rj2']);
    const j = JSON.stringify(Object.keys(old.blk).sort());
    const s0 = spec(old);
    ok(s0.includes('Выключатель 1-клавишный · Schneider AtlasDesign, белый × 1') && s0.includes('Розетка 2×RJ45 · Schneider AtlasDesign, белый × 1'), s0.join('; '));
    ok(s0[0] === 'Рамка 3-постовая горизонтальная 225 × 83 мм · Schneider AtlasDesign, белый, ATN000103 × 1', s0[0]);
    meshes(old);
    blkPanel(old);
    const k1 = JSON.parse(JSON.stringify(old.blk));
    ok(!k1.vers && !k1.frame && JSON.stringify(Object.keys(old.blk).filter(k => !['fmat', 'fcol', 'frameCol'].includes(k)).sort()) === JSON.stringify(JSON.parse(j).filter(k => !['fmat', 'fcol', 'frameCol'].includes(k))), 'the block is not changed');
    // the same project saved without the new fields and opened again: the mechanisms are the same, no remark of the catalogue
    {
      const js = JSON.parse(snapshot());
      const list = js.ents || js.S.ents;
      const o = list.find(e => e.id === old.id);
      delete o.blk.vers;
      restore(JSON.stringify(js));
      const r = S.ents.find(e => e.id === old.id);
      ok(r && r.blk.mods.join() === 'sw1,s,rj2' && r.blk.posts === 3 && !r.blk.frame, 'opened: ' + JSON.stringify(r && r.blk));
      ok(JSON.stringify(spec(r)) === JSON.stringify(s0) && !issues(r).length && model(meshes(r)).length, 'the same rows and the models');
    }
    const leg = dev(['s', 'sw2'], { series: 'Стандарт, антрацит', col: undefined });
    ok(/Schneider AtlasDesign, антрацит × 1$/.test(spec(leg)[0]) && model(meshes(leg)).length, 'an old colour of the program: ' + spec(leg)[0]);

    // ArtGallery has its own frames and mechanisms (test 1930), the flush series is not touched
    const gal = dev(['sw1', 'rj'], { series: SERIES[1] });
    ok(!spec(gal).some(s => /ATN/.test(s)), spec(gal)[0]);
    ok(!frm(meshes(dev(['s'], { series: SERIES[2] }))).length, 'no frame of the flush series');

    // the depth of the box
    const deep = e => {
      const r = [];
      mechDepthIssues(e, (a, lvl, t) => r.push([lvl, t]));
      return r;
    };
    ok(!deep(dev(['s', 'sw1', 'dim', 'usb'])).length, 'the box 40');
    const th = deep(dev(['sw1', 'therm']));
    ok(th.length === 1 && th[0][0] === 'warn' && /6,4 мм/.test(th[0][1]) && /Термостат/.test(th[0][1]), 'the thermostat: ' + th);

    // the ports: signal posts get low-current wires, the USB outlets — 230 V; the keys of the new switches
    const wire = (mods, kind) => wireKind({ type: 'wire', from: dev(mods, {}, kind).id, to: null, group: 1, cable: '' });
    ok(wire(['hdmi']) === 'av' && wire(['audio']) === 'av' && wire(['tel']) === 'rj45' && wire(['tvrj']) === 'tv' && wire(['rjh', 'blank']) === 'rj45', 'low-current wires');
    ok(wire(['usb']) === 'sock' && wire(['s', 'hdmi']) === 'sock' && wire(['rj']) === 'rj45' && wire(['tv']) === 'tv', '230 V');
    ok(/кабель HDMI/.test(blkPanel(dev(['hdmi']))) && /230 В: L, N, PE/.test(blkPanel(dev(['usb']))), 'the ports in the panel');
    ok(switchKeys(dev(['sw3', 'btn2', 'card', 'shut'])).length === 6, 'the keys');
    console.log('ALL OK at1 mechanisms and frames');
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
})();
