// ph1 (owner 2026-12-20): the groups by the phases. With a three-phase input the single-phase groups are spread over L1 / L2 / L3 with the
// loads levelled (the largest group first, on the phase with the least load), a group may have its own phase (by hand: the table of the groups,
// the device in the panel), a single-phase input puts everything on L1; the imbalance is shown in % without a judgement (no norm in the knowledge
// base); the assembly by the groups with a three-phase input takes the 3P+N devices and puts the breakers by their phases; the single-line
// diagram and the list of the devices show the phase of a group.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    // ---- the balancing on given loads
    S.elec.groups = [
      { n: 1, name: 'a', brk: 'C16', cable: 'ВВГнг(А)-LS 3×2,5' },
      { n: 2, name: 'b', brk: 'C16', cable: 'ВВГнг(А)-LS 3×2,5' },
      { n: 3, name: 'c', brk: 'C16', cable: 'ВВГнг(А)-LS 3×2,5' },
      { n: 4, name: 'd', brk: 'C10', cable: 'ВВГнг(А)-LS 3×1,5' },
      { n: 5, name: 'e', brk: 'C10', cable: 'ВВГнг(А)-LS 3×1,5' },
      { n: 6, name: 'f', brk: 'C10', cable: 'ВВГнг(А)-LS 3×1,5' },
      { n: 7, name: 'off', brk: '—', cable: '' }
    ];
    const st = new Map([
      [1, { P: 3000 }],
      [2, { P: 2000 }],
      [3, { P: 2000 }],
      [4, { P: 1000 }],
      [5, { P: 1000 }],
      [6, { P: 500 }],
      [7, { P: 9999 }]
    ]);
    let G = groupPhases(st, true);
    ok(G.ph3 && !G.ph.has(7), 'a group without a device takes no phase');
    ok([1, 2, 3, 4, 5, 6].map(n => G.ph.get(n)).join() === '1,2,3,2,3,1', 'the largest first on the least loaded phase: ' + [...G.ph]);
    ok(G.load.join() === '3500,3000,3000', 'loads L1 L2 L3: ' + G.load);
    ok(Math.abs(G.skew - (500 / 3500) * 100) < 1e-9, 'imbalance (max − min) / max: ' + G.skew);
    // a group by hand keeps its phase, the others level around it
    ok(elecGroupPhase(1, 3) && S.elec.groups[0].ph === 3, 'the phase by hand is written');
    G = groupPhases(st, true);
    ok(G.ph.get(1) === 3 && G.man.has(1) && G.man.size === 1, 'group 1 on L3 by hand');
    ok(G.ph.get(2) === 1 && G.ph.get(3) === 2, 'the others fill L1 and L2 first: ' + [...G.ph]);
    ok(elecGroupPhase(1, 0) && !('ph' in S.elec.groups[0]), '«авто» removes the phase by hand');
    ok(!elecGroupPhase(99, 2), 'no such group');
    // single-phase input: everything on L1
    G = groupPhases(st, false);
    ok(!G.ph3 && [...G.ph.values()].every(p => p === 1) && G.skew === 0 && G.load[1] === 0, 'single-phase: all L1');
    // ---- the input of the panel: the choice before the assembly, then the main breaker
    const P_ = S.x.panel;
    P_.mods = [];
    P_.head = { relay: true, surge: true, uzoF: true, meter: true };
    ok(!panelIs3ph(), 'single-phase by default');
    P_.head.ph3 = true;
    ok(panelIs3ph(), 'the choice «Трёхфазный ввод»');
    // ---- the assembly with a three-phase input (the demo flat: its groups and their real loads)
    sample('flat');
    documentState.docVer++;
    const P2 = S.x.panel;
    P2.head = { relay: true, surge: true, uzoF: true, meter: true, ph3: true };
    buildPanel();
    const ks = P2.mods.map(m => m.k);
    ok(ks[0] === 'mcb4' && panelIs3ph(), 'the main breaker 3P+N: ' + ks.slice(0, 5));
    ok(ks.includes('meter3') && ks.includes('surge4') && !ks.includes('relay') && !ks.includes('meter') && !ks.includes('surge'), 'the 3P+N meter and surge arrester, no single-phase relay: ' + ks);
    const fire = P2.mods.find(m => m.k === 'uzo4');
    ok(fire && fire.head === true && /100 мА/.test(fire.r), 'the fire RCD 4P at the head');
    const GP = groupPhases(groupStats(), true);
    ok(GP.ph.size > 2 && new Set(GP.ph.values()).size === 3, 'the groups of the flat on all three phases');
    // the breakers go by the phase (L1, then L2, then L3)
    const brk = P2.mods.filter(m => /^(mcb1|rcbo)$/.test(m.k) && (m.g || []).length);
    // (the direct ones, then the ones behind the RCDs — each list by the phases)
    const iu = P2.mods.findIndex(m => m.k === 'uzo');
    const direct = brk.filter(m => iu < 0 || P2.mods.indexOf(m) < iu);
    const seq = direct.map(m => GP.ph.get(m.g[0]));
    ok(seq.length > 1 && seq.every((p, i) => !i || p >= seq[i - 1]), 'the breakers in the order of the phases: ' + seq);
    // the RCDs of the groups: one phase each
    for (const u of P2.mods.filter(m => m.k === 'uzo'))
      ok(new Set(u.g.map(n => GP.ph.get(n))).size === 1, 'the groups of an RCD on one phase: ' + u.g);
    // the phase of the devices: of the group (no 3P comb)
    const mph = panelModPhases();
    ok(brk.every(m => mph.get(m.id) === GP.ph.get(m.g[0])), 'the device takes the phase of its group');
    // a single-phase comb never joins two phases
    for (const c of panelCombRuns()) ok(c.ph === 3 || new Set(c.ids.map(id => mph.get(id) || 1)).size === 1, 'one phase under a 1P comb: ' + c.ids);
    // the checks: the loads of the phases and the imbalance, no judgement
    const ck = panelChecks();
    const ph = ck.find(c => /^Нагрузка фаз: L1/.test(c.t));
    ok(ph && ph.lvl === 'info' && /перекос \d+ %/.test(ph.t) && /Нормы допустимого перекоса в базе знаний нет/.test(ph.d), 'the imbalance without a judgement: ' + JSON.stringify(ph));
    // the single-line diagram: the input 380/220, the main 3P+N, the row «Фаза»
    const sv = elecSchemeSvg().svg;
    ok(/Ввод 380\/220 В/.test(sv) && /3P\+N/.test(sv) && />Фаза</.test(sv) && />L1</.test(sv) && />L2</.test(sv) && />L3</.test(sv), 'the diagram shows the phases');
    ok(/L1, L2, L3, N, PE/.test(sv), 'the bus of the diagram');
    // the list of the devices: «гр. N · Lx»
    const g0 = brk[0];
    ok(new RegExp('гр\\. ' + g0.g[0] + ' · L' + GP.ph.get(g0.g[0])).test(listHTML()), 'the list shows the phase of the group');
    // the phase by hand at the device moves the group (the order stays — the wires and the combs follow)
    const last = brk[brk.length - 1];
    elecGroupPhase(last.g[0], 1);
    ok(panelModPhases().get(last.id) === 1, 'the device follows the phase chosen by hand');
    ok(modPhaseHTML(last).includes('data-gph="' + last.g[0] + '"'), 'the choice of the phase in the editor of the device');
    // single-phase project: the diagram and the list as before
    sample('flat');
    documentState.docVer++;
    buildPanel();
    ok(S.x.panel.mods[0].k === 'main2' && !panelIs3ph(), 'single-phase demo: main 2P');
    const sv1 = elecSchemeSvg().svg;
    ok(/Ввод 230 В/.test(sv1) && !/>Фаза</.test(sv1), 'single-phase diagram without phases');
    ok(!panelChecks().some(c => /^Нагрузка фаз/.test(c.t)), 'no phase check with a single-phase input');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
