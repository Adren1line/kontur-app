// em1: the devices and the enclosures of the panel as data (din-kinds.js, the library types «din» and «panelbox»), without a maker (the rule of the owner of 2026-12-24):
// the internal articles, a new kind by one record, the widths by the drawings with a step of 0.5, an old project keeps all its devices, nothing is left of the replaced models,
// the niche and the depth of the wall, the ways out of an overfull row, the wires come to the clamps of the new models.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const fs = require('fs'),
      path = require('path'),
      ROOT = path.join(__dirname, '..', '..');
    // ---- the records
    const BRAND =
      /schneider|merlin|gerin|resi9|acti9|legrand|abb|iek|tdm|ekf|shelly|wiren|mean well|hdr-|d-link|teltonika|digitop/i;
    const groups = new Set(DIN_GROUPS.map(g => g[0]));
    ok(
      DIN_GROUPS.map(g => g[1]).join() ===
        'Защита,Коммутация и автоматика,Учёт,Умный дом,Питание и связь,Шины и клеммы',
      'the groups of the choice'
    );
    const arts = new Map();
    for (const q of DIN_KINDS) {
      ok(q.k && q.n && groups.has(q.g) && q.art && q.w * 2 === Math.round(q.w * 2), q.k + ': the record');
      ok(!BRAND.test(q.n) && !BRAND.test(dinArt(q)) && !BRAND.test(q.short || ''), q.k + ': a maker in ' + q.n);
      const a = dinArt(q);
      ok(/^ЭМ-/.test(a) && !arts.has(a), `${q.k}: the article ${a} ${arts.get(a) || ''}`);
      arts.set(a, q.k);
      if (dinRole(q.k, 'bus') || dinRole(q.k, 'blank')) continue;
      for (const w of q.wv || [q.w]) {
        const r = dinModelOf(q.k, w);
        ok(r, `${q.k}, ${w}: no model`);
        ok(
          r.meta.fixed || !/^em-/.test(r.id) || Math.abs(r.meta.w - w * 17.5) <= Math.max(3.2, w * 0.9),
          `${q.k}: the model ${r.meta.w} mm in ${w} modules`
        );
        ok(!BRAND.test(r.name) && !BRAND.test(r.brand || ''), r.id + ': a maker in the name');
      }
      ok(dinSchemeSvg(q.k).startsWith('<svg'), q.k + ': the scheme');
    }
    const art = (k, r, wd) => dinArt({ k, r, wd });
    ok(art('mcb1', 'C16') === 'ЭМ-АВ-1P-C16', art('mcb1', 'C16'));
    ok(art('uzoA', '40 А / 30 мА') === 'ЭМ-УЗО-2P-40/30-A', art('uzoA', '40 А / 30 мА'));
    ok(
      art('rcbo', 'C16 / 30 мА') === 'ЭМ-АВДТ-1P+N-C16/30' &&
        art('rcbo', 'C16 / 30 мА', 1) === 'ЭМ-АВДТ-1P+N-C16/30-1М',
      'RCBO'
    );
    ok(
      dinArt({ k: 'nbus' }, 12) === 'ЭМ-ШН-12' &&
        dinArt({ k: 'pebus' }, 24) === 'ЭМ-ШЗ-24' &&
        dinArt({ k: 'nbus' }) === 'ЭМ-ШН',
      'the bars'
    );
    ok(
      dinKind('wifi').hid &&
        dinKind('wifi').m === 'em-kn-6' &&
        dinKind('wifi').poles === 4 &&
        dinTerminals('wifi', 0, 105, 0, 0).every(q => q.t && q.b),
      'the former conditional device: old projects only, its four clamps'
    );
    ok(
      !libModelsOf('electrical', 'din').some(q => /iek|tdm|conditional/i.test(q.id + q.brand + q.name)),
      'the replaced bars and the controller are gone'
    );
    ok(
      art('cont', '20 А') === 'ЭМ-КМ-2P-20' &&
        art('relay', '63 А') === 'ЭМ-РН-63' &&
        art('surge4', '') === 'ЭМ-УЗИП-3P+N',
      'the articles of the rule'
    );
    // ---- the limits of triangles (dist/models is not needed: the sources)
    const tri = id => {
      const n = {};
      let g = '';
      for (const l of fs.readFileSync(path.join(ROOT, 'models/src/electrical', id, 'model.obj'), 'utf8').split('\n')) {
        if (l.startsWith('usemtl ')) g = l.slice(7).split('_')[0];
        else if (l.startsWith('f ')) n[g] = (n[g] || 0) + 1;
      }
      return n;
    };
    // em2: the levers read on the white body — almost black, a disconnector and a changeover switch are grey; the same colours in the generator of the models and on the drawing; no КНШ
    const gen = fs.readFileSync(path.join(ROOT, 'tools', 'sc-din.py'), 'utf8');
    ok(/LEV, BEAK, SWL = '#23272b', '#3a3f46', '#666a70'/.test(gen), 'the colours of the levers of the models');
    const levOf = k =>
      (moduleSvg({ id: 'x', k, r: '', g: [] }, k, 0, 0, dinKind(k).w * 17.5, '#2b2f35', false, '', null).match(
        /class="dinlever"[^>]*fill="([^"]+)"/
      ) || [])[1];
    for (const k of ['main2', 'mcb1', 'mcb3', 'uzo', 'uzo4', 'rcbo', 'afdd'])
      ok(levOf(k) === '#23272b', k + ': the lever is dark: ' + levOf(k));
    for (const k of ['sw1', 'sw2', 'chg3']) ok(levOf(k) === '#666a70', k + ': the lever is grey: ' + levOf(k));
    for (const [id, c] of [
      ['em-av-1p', '23272b'],
      ['em-uzo-2p', '23272b'],
      ['em-avdt-2', '23272b'],
      ['em-uzdp', '23272b'],
      ['em-vn-2p', '666a70'],
      ['em-pv-3p', '666a70']
    ])
      for (const st of ['near', 'mid'])
        ok(
          fs
            .readFileSync(path.join(ROOT, 'models/src/electrical/din', id, 'model.mtl'), 'utf8')
            .includes('newmtl ' + st + '_' + c),
          id + ' ' + st + ': the colour of the lever'
        );
    ok(
      !libModelInfo('knsh-4x7') &&
        dinModelOf('cross', 4).id === 'em-kr-4p' &&
        dinArt({ k: 'cross', r: '100 А' }) === 'ЭМ-КР-4P-100',
      'the cross module'
    );
    for (const r of libModelsOf('electrical', 'din').filter(q => /^em-/.test(q.id))) {
      const n = tri('din/' + r.id);
      if (r.meta.bus) {
        // em3: the bars N / PE — the brass, the screws and the holes of the wires, the insulator
        const c = n.near + (n.ins || 0) + (n.pit || 0);
        ok(c <= 25 * r.meta.bus.n + 220 && c <= 700, r.id + ': ' + c + ' triangles');
        ok(r.ports.length === r.meta.bus.n && r.ports.every(q => q.s === 'screw'), r.id + ': a clamp per screw');
        continue;
      }
      ok(
        n.near <= 350 * Math.max(1, r.meta.mod) && n.mid <= 40 && n.far <= 12,
        `${r.id}: ${JSON.stringify(n)} on ${r.meta.mod} modules`
      );
    }
    const boxes = libModelsOf('electrical', 'panelbox');
    ok(boxes.length >= 30, 'the enclosures: ' + boxes.length);
    for (const r of boxes) {
      const s = Object.values(tri('panelbox/' + r.id)).reduce((a, b) => a + b, 0);
      ok(s <= 1500, `${r.id}: ${s} triangles`);
      ok(!BRAND.test(r.name) && /^ЭЩ-(В|Н|IP65|М|С|СП)-\d+$/.test(boxArt(r)), r.name + ' ' + boxArt(r));
    }
    // ---- nothing is left of the replaced models
    ok(!libModelsOf('electrical', 'din').some(r => /merlin/i.test(JSON.stringify(r))), 'the catalogue');
    const walk = d =>
      fs
        .readdirSync(d, { withFileTypes: true })
        .flatMap(f => (f.isDirectory() ? walk(path.join(d, f.name)) : [path.join(d, f.name)]));
    ok(
      !walk(path.join(ROOT, 'src')).some(f => /merlin/i.test(f) || /merlin.?gerin/i.test(fs.readFileSync(f, 'utf8'))),
      'the code'
    );
    ok(!walk(path.join(ROOT, 'models')).some(f => /merlin/i.test(f)), 'the files of the models');
    if (fs.existsSync(path.join(ROOT, 'dist', 'models')))
      ok(!fs.readdirSync(path.join(ROOT, 'dist', 'models')).some(f => /merlin/i.test(f)), 'the build');
    // ---- an old project: widths and kinds of before, nothing is lost
    S.ents.length = 0;
    const P = S.x.panel;
    Object.assign(P, { auto: false, box: 24, mount: 'surface', door: 'open', wires: [], comb: {}, cover: true });
    S.elec.groups = [1, 2, 3].map(n => ({ n, name: 'г' + n, brk: 'C16', cable: 'ВВГнг(А)-LS 3×2,5' }));
    const old = [
      ['main2', 'C40', 0],
      ['surge4', '', 0],
      ['uzoF', '63 А / 100 мА', 0],
      ['mcb1n', 'C16', 0, [1], { wd: 2 }],
      ['blank', '', 0],
      ['meter6', '', 1],
      ['timer', '', 1],
      ['cont', '25 А', 1, [], { wd: 2 }],
      ['irel', '16 А', 0],
      ['wrong-kind', '', 1]
    ];
    P.mods = old.map(([k, r, row, g, e], i) => ({ id: 'o' + i, k, r, g: g || [], label: '', row, ...(e || {}) }));
    const before = JSON.stringify(P.mods);
    let L = panelLayout();
    ok(JSON.stringify(P.mods) === before, 'the project is not rewritten by drawing');
    const its = L.rowsL.flatMap(R => R.items);
    const wOf = k => its.find(i => i.m.k === k).w;
    ok(
      wOf('surge4') === 5 && wOf('mcb1n') === 1 && wOf('meter6') === 6 && wOf('timer') === 2.5 && wOf('cont') === 2,
      'the widths by the drawings'
    );
    ok(its.length === old.length && !L.rowsL.some(R => R.over), 'every device has its place');
    ok(
      dinArt(P.mods[7]) === 'ЭМ-КМ-2P-25' && dinArt(P.mods[8]) === 'ЭМ-РП-16',
      'the rating of the old project is kept'
    );
    for (const f of [panelSvgMM, listHTML, () => checksHTML(panelChecks())])
      ok(!BRAND.test(f(null)), 'a maker in the panel: ' + (f(null).match(BRAND) || [])[0]);
    ok(
      listHTML().includes('ЭМ-АВ-2P-C40') &&
        listHTML().includes('ЭЩ-Н-24') &&
        panelSvgMM(null).includes('ЭМ-АВ-2P-C40'),
      'the articles in the list and on the drawing'
    );
    const got = [];
    panelMeshes({ z: 1700, meshes: got });
    ok(got.length > 3 && got.every(m => m.pos.every(Number.isFinite)), 'the panel is drawn without the models loaded');
    // ---- a free place gives way to a device that became wider; no room at all — a remark with buttons
    P.mods = [['main2'], ['uzo4'], ['surge4'], ['blank'], ['mcb1']].map(([k], i) => ({
      id: 'f' + i,
      k,
      r: '',
      g: [],
      label: '',
      row: 0
    }));
    L = panelLayout();
    ok(
      L.rowsL[0].used === 12 && !L.rowsL[0].over && L.rowsL[0].free.length === 1,
      'the free place gave way: ' + L.rowsL[0].used
    );
    P.mods.push({ id: 'x', k: 'mcb2', r: 'C16', g: [], label: '', row: 0 });
    L = panelLayout();
    ok(
      L.rowsL[0].over && panelChecks().some(c => /не помещаются/.test(c.t) && c.acts.length === 2),
      'the remark with the buttons'
    );
    panelFitActs()[0].run();
    ok(
      !panelLayout().rowsL.some(R => R.over) && P.mods.length === 6,
      'moved to the other row: ' + JSON.stringify(panelLayout().rowsL.map(R => R.used))
    );
    P.mods.find(m => m.id === 'x').row = 0;
    panelFitActs()[1].run();
    ok(!panelLayout().rowsL.some(R => R.over) && panelSize().box === 36 && P.mods.length === 6, 'a larger enclosure');
    // ---- half a module: neighbours side by side, a comb is not laid over it
    P.box = 24;
    P.mods = [['main2'], ['mcb1', [1]], ['aux'], ['mcb1', [2]], ['mcb1', [3]]].map(([k, g], i) => ({
      id: 'h' + i,
      k,
      r: 'C16',
      g: g || [],
      label: '',
      row: 0
    }));
    L = panelLayout();
    ok(
      L.rowsL[0].items.map(i => i.x).join() === '0,2,3,3.5,4.5' && L.rowsL[0].used === 5.5,
      'the places: ' + L.rowsL[0].items.map(i => i.x)
    );
    const cr = panelCombRuns(L);
    ok(cr.length === 1 && cr[0].x === 3.5 && cr[0].poles === 2, 'the comb: ' + JSON.stringify(cr));
    // ---- a kind by one record: the name, the article, the drawing, the model
    dinKindAdd({
      k: 'demo-new',
      n: 'Новый аппарат',
      g: 'auto',
      art: 'НА',
      p: '2P',
      w: 1.5,
      r: '10 А',
      poles: 2,
      des: 'KX',
      m: 'em-ru',
      look: 'screen',
      short: 'НА',
      role: ['brk'],
      sch: ['box', '1 3', '2 4']
    });
    P.mods.push({ id: 'n1', k: 'demo-new', r: '10 А', g: [1], label: '', row: 1 });
    L = panelLayout();
    ok(
      L.rowsL[1].items[0].w === 1.5 && dinArt(P.mods[5]) === 'ЭМ-НА-2P-10' && panelTerms(L).has('n1|1|b'),
      'the new kind in the layout and the wiring'
    );
    ok(
      listHTML().includes('Новый аппарат') && panelWires(L).some(w => w.a === 'n1|0|b'),
      'in the list; its outgoing line'
    );
    // ---- the wires come into the windows of the models; tall devices move the duct away
    const T = panelTerms(L);
    for (const it of L.rowsL[0].items) {
      const t = T.get(it.m.id + '|0|b'),
        r = dinModelOf(it.m.k, it.w),
        p = r.ports.find(q => q.id === 'b0');
      if (!t || !p) continue;
      ok(
        Math.abs(t.w3.y - (70 + p.p[1])) < 1e-6 && Math.abs(t.w3.z - (L.H - L.rowsL[0].y + p.p[2])) < 1e-6,
        it.m.k + ': the end of the wire in the window'
      );
    }
    P.mods = [
      ['main2', 0],
      ['rcbo', 0, [1], { wd: 1 }],
      ['mcb1', 1, [2]]
    ].map(([k, row, g, e], i) => ({ id: 'd' + i, k, r: 'C16', g: g || [], label: '', row, ...(e || {}) }));
    L = panelLayout();
    const dy = panelChannels(L).ducts[0];
    ok(
      dy - 14.5 >= L.rowsL[0].y + dinReach('rcbo', 1).down && dy + 14.5 <= L.rowsL[1].y - dinReach('mcb1', 1).up,
      'the duct between the rows is clear: ' + dy
    );
    ok(
      !panelWireClash(L).some(c => c.kind === 'comb' || c.kind === 'device'),
      'the wires: ' + JSON.stringify(panelWireClash(L).map(c => c.msg))
    );
    // ---- the niche by the wall, the depth of the wall
    P.mount = 'flush';
    P.box = 24;
    const w = {
      id: uid(),
      type: 'wall',
      a: { x: 0, y: 100 },
      b: { x: 3000, y: 100 },
      th: 200,
      h: 2700,
      z: 0,
      wt: S.curWt,
      layer: 'Стены'
    };
    S.ents.push(w);
    const e = {
      id: uid(),
      type: 'dev',
      kind: 'panel',
      p: { x: 1500, y: 0 },
      rot: 0,
      z: 1700,
      host: w.id,
      layer: 'Электрика'
    };
    S.ents.push(e);
    let D = panelDims(e);
    ok(
      D.niche.W === 330 && D.niche.H === 435 && D.frame.W === 344 && D.frame.H === 474 && D.per === 14,
      'the niche in masonry: ' + JSON.stringify(D.niche)
    );
    ok(!panelWallCheck(e), 'a wall of 200 mm holds the panel');
    w.th = 100;
    ok(/не помещается в стену/.test(panelWallCheck(e)), 'a wall of 100 mm does not');
    ok(boxNicheOf(D.rec.meta, true).W === 310 && boxNicheOf(D.rec.meta, true).H === 420, 'the niche in a frame wall');
    // every choice of the enclosures keeps the numbers of the old projects
    for (const mount of ['surface', 'flush'])
      for (const n of [12, 18, 24, 36, 48, 54, 72]) ok(boxPick(mount, n).meta.mod === n, `${mount} ${n}`);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 0);
