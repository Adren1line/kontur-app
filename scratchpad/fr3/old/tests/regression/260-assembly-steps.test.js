// v59.104: assembly instruction of furniture — the steps (number, order, content) depend on the item: wardrobe with drawers, coupe, chest of drawers,
// wall cabinet, open rack, a kitchen (typical modules + kitchen steps) and an island; every step has a picture, parts, hardware and a detail.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('villa');
    changed();
    const runs = [{ a: P(500, 300), b: P(3100, 300) }];
    const mk = (pr, join) => {
      const e = cwCreate(runs, pr, x => (((x.id = S.nextId++), S.ents.push(x)), x));
      if (join) e.cfg = { ...e.cfg, join };
      documentState.docVer++;
      return furnModel('casework', e.id);
    };
    const ids = M => asmModel(M).steps.map(s => s.id);
    // wardrobe with inner drawers: the full chain of steps
    const w = mk('wardrobe');
    const wi = ids(w);
    ok(wi.length >= 12, 'wardrobe steps: ' + wi.join());
    for (const id of [
      'carcass',
      'top',
      'back',
      'shelves',
      'drawerbox',
      'drawers',
      'fronts',
      'handles',
      'adjust',
      'wall',
      'caps'
    ])
      ok(wi.includes(id), 'wardrobe has step ' + id + ': ' + wi.join());
    ok(
      wi.indexOf('carcass') < wi.indexOf('back') &&
        wi.indexOf('back') < wi.indexOf('shelves') &&
        wi.indexOf('drawerbox') < wi.indexOf('drawers') &&
        wi.indexOf('drawers') < wi.indexOf('fronts') &&
        wi.indexOf('fronts') < wi.indexOf('wall'),
      'order of steps'
    );
    for (const st of asmModel(w).steps) {
      ok(
        st.title && st.text.length && asmHasDetail(st.detail),
        'step ' + st.id + ' has title, text and detail ' + st.detail
      );
      ok(
        st.news.every(e => e.b && e.b.length === 6),
        'new parts of ' + st.id + ' have boxes'
      );
    }
    // all positions are used with their quantity, each exactly once
    const pq = {};
    for (const st of asmModel(w).steps) for (const q of st.parts) pq[q.pos] = (pq[q.pos] || 0) + q.qty;
    ok(
      w.P.every(p => pq[p.no] === p.qty),
      'positions and quantities in the steps'
    );
    // the sheets: kit (parts, hardware) and one sheet per step
    const sh = furnSheets(w, null).map(s => s.n);
    ok(
      sh.filter(n => /^Комплект: детали/.test(n)).length >= 1 && sh.some(n => /^Комплект: фурнитура/.test(n)),
      'kit sheets'
    );
    ok(
      sh.filter(n => /^Сборка, шаг/.test(n)).length === wi.length,
      'a sheet per step: ' + sh.filter(n => /^Сборка/.test(n)).length + ' / ' + wi.length
    );
    // the joint of the carcass follows the setting: minifix → eccentrics, bolts, dowels instead of confirmats
    const wm = mk('wardrobe', 'minifix');
    const hm = asmModel(wm).steps.find(s => s.id === 'carcass');
    ok(
      hm.hw.some(h => h.k === 'cam') &&
        hm.hw.some(h => h.k === 'dowel') &&
        hm.hw.some(h => h.k === 'bolt') &&
        !hm.hw.some(h => h.k === 'conf'),
      'minifix hardware at the carcass'
    );
    ok(hm.detail === 'minifix' && asmModel(w).steps[0].detail === 'conf', 'detail of the joint');
    ok(
      asmModel(wm)
        .steps.find(s => s.id === 'caps')
        .hw.some(h => h.k === 'camcap'),
      'caps of eccentrics'
    );
    // other products: different steps
    const t = ids(mk('tumba'));
    ok(
      t.includes('drawerbox') && t.includes('drawers') && !t.includes('shelves') && !t.includes('coupe'),
      'chest of drawers: ' + t.join()
    );
    const wc = ids(mk('wallcab'));
    ok(wc.includes('fronts') && wc.includes('wall') && !wc.includes('drawerbox'), 'wall cabinet: ' + wc.join());
    const wcs = asmModel(mk('wallcab')).steps.find(s => s.id === 'wall');
    ok(
      wcs.hw.some(h => h.k === 'hanger'),
      'wall cabinet hangers'
    );
    const rk = ids(mk('rack'));
    ok(
      !rk.includes('back') && !rk.includes('fronts') && !rk.includes('drawers') && rk.includes('shelves'),
      'open rack: ' + rk.join()
    );
    const cp = ids(mk('coupe'));
    ok(cp.includes('coupe') && !cp.includes('handles') && cp.includes('drawers'), 'coupe: ' + cp.join());
    ok(
      asmModel(mk('coupe'))
        .steps.find(s => s.id === 'coupe')
        .hw.some(h => h.k === 'track'),
      'coupe rails in the step'
    );
    // several sections: the picture of a step shows one section, the others are named in the note; positions are for all sections
    const wA = asmModel(w);
    const s0 = wA.steps.find(q => q.id === 'carcass');
    const rp = asmRep(wA, s0);
    ok(rp && rp.same.length === 3, 'one section is drawn, three more are named: ' + (rp && rp.same.join()));
    ok(
      asmStepItems(w, wA, s0).filter(q => q.st === 'new').length < s0.news.length,
      'the picture of the carcass step holds one section only'
    );
    ok(
      wA.steps.every(q => !asmRep(wA, q) || asmStepItems(w, wA, q).length > 0),
      'every picture has items'
    );
    // the hinge step: mounting plates stand on the panels and do not move with the door; the arms go with the door
    const hs = wA.steps.find(q => q.id === 'fronts');
    ok(
      hs.news.some(e => e.syn === 'plate') && hs.news.some(e => e.syn === 'arm') && hs.news.some(e => e.syn === 'cup'),
      'plates, arms and cups in the hinge step'
    );
    ok(
      asmStepItems(w, wA, hs).filter(q => q.st === 'metal' && q.off && !q.off[0] && !q.off[1] && !q.off[2]).length >= 3,
      'plates are not shifted'
    );
    // no step sheet cuts a name with an ellipsis: the names are wrapped
    for (const sh2 of furnSheets(w, null).filter(q => /^Сборка/.test(q.n)))
      ok(!/[А-Яа-яA-Za-z0-9)]…</.test(sh2.svg()), 'no cut text on «' + sh2.n + '»');
    // a cabinet (TV stand)
    const cab = S.ents.find(e => e.type === 'cab');
    const cm = furnModel('cab', cab.id);
    const ci = ids(cm);
    ok(ci.includes('carcass') && ci.includes('drawerbox'), 'cabinet: ' + ci.join());
    // a kitchen
    window.__kit = true;
    const kit = S.ents.find(e => e.type === 'kitchen');
    const KM_ = furnModel('kitchen', kit.id);
    const ks = furnSheets(KM_, null).map(s => s.n);
    const kA = KM_._asm || (furnSheets(KM_, null), KM_._asm);
    const asmN = ks.filter(n => /^Сборка \d+/.test(n)).length;
    ok(kA.groups.length >= 2 && kA.groups.length <= 3, 'typical modules: ' + kA.groups.length);
    ok(kA.kit.length >= 5, 'kitchen steps: ' + kA.kit.map(s => s.id).join());
    for (const id of ['kbase', 'ktop', 'kplinth', 'kfinish'])
      ok(
        kA.kit.some(s => s.id === id),
        'kitchen step ' + id
      );
    ok(asmN === kA.kit.length + kA.groups.reduce((a, g) => a + g.steps.length, 0), 'sheet per step in the kitchen');
    ok(
      kA.groups.every(
        g => g.steps.some(s => s.id === 'carcass') && g.steps.some(s => s.id === 'back' || s.id === 'drawerbox')
      ),
      'every typical module has its steps'
    );
    ok(
      kA.groups.some(g => g.steps.some(s => s.id === 'drawerbox')) &&
        kA.groups.some(g => g.steps.some(s => s.id === 'fronts')),
      'module with drawers and module with doors'
    );
    ok(new Set(kA.kit.map(s => s.no)).size === kA.kit.length, 'step numbers are continuous');
    // L-shaped kitchen: the walls stand at a right angle, the modules along both of them
    const kL = addEnt({
      type: 'kitchen',
      runs: [
        { a: P(0, 5000), b: P(0, 3000) },
        { a: P(0, 3000), b: P(3500, 3000) }
      ],
      cfg: kitDefaults(),
      mods: [],
      layer: ensureLayer('Мебель')
    });
    kitAutofill(kL);
    documentState.docVer++;
    const LM = furnModel('kitchen', kL.id);
    const LS = asmKitScene(LM);
    ok(LS.F.runs.length === 2, 'two runs in the scene');
    ok(
      LS.b[3] - LS.b[0] > 1500 && LS.b[4] - LS.b[1] > 1500,
      'the L-shape takes both directions: ' + LS.b.map(Math.round).join()
    );
    const L1 = LS.mods.filter(m => m.r === LS.F.runs[0]),
      L2 = LS.mods.filter(m => m.r === LS.F.runs[1]);
    const ext = ms => [
      Math.min(...ms.map(m => m.body[0])),
      Math.max(...ms.map(m => m.body[3])),
      Math.min(...ms.map(m => m.body[1])),
      Math.max(...ms.map(m => m.body[4]))
    ];
    const e1 = ext(L1),
      e2 = ext(L2);
    ok(
      e1[1] - e1[0] > 1500 !== e2[1] - e2[0] > 1500 || e1[3] - e1[2] > 1500 !== e2[3] - e2[2] > 1500,
      'the runs are perpendicular'
    );
    ok(
      LS.mods.every(m => m.body.every(Number.isFinite)),
      'finite boxes'
    );
    ok(
      !LS.mods.some((m, i) =>
        LS.mods.some(
          (n, j) =>
            j > i &&
            m.body[0] < n.body[3] - 5 &&
            n.body[0] < m.body[3] - 5 &&
            m.body[1] < n.body[4] - 5 &&
            n.body[1] < m.body[4] - 5 &&
            m.body[2] < n.body[5] - 5 &&
            n.body[2] < m.body[5] - 5 &&
            m.row === n.row
        )
      ),
      'modules do not overlap'
    );
    // an island
    const isl = addEnt({
      type: 'kisland',
      kind: 'island',
      p: P(1903000, 2400),
      rot: 0,
      cfg: {},
      mods: null,
      kit: kit.id,
      layer: 'Кухня'
    });
    documentState.docVer++;
    const IM = furnModel('kitchen', isl.id);
    ok(IM.units.length > 0 && IM.P.length > 0, 'island model: units ' + IM.units.length);
    const isn = furnSheets(IM, null).map(s => s.n);
    ok(
      isn.filter(n => /^Сборка \d+/.test(n)).length >= 8 && isn.some(n => /Комплект: фурнитура/.test(n)),
      'island sheets'
    );
    ok(
      IM._asm.kit.some(s => s.id === 'kbase'),
      'island steps of the whole'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 4).join(' | '));
  }
}, 0);
