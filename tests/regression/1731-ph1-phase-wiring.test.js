// ph1 (owner 2026-12-20): the wires of the panel by the phases. A three-phase input brings L1, L2, L3 to the poles 1–3 of the main breaker 3P+N;
// every breaker of a group is fed from the pole of its phase; a single-phase comb joins one phase and is fed once; a 3P comb is fed by one wire
// per phase (to the first breaker of the phase) and gives every breaker the phase of its tooth (a group set to another phase — a warning); the wire
// L takes the colour of its phase on the drawing (L1 yellow, L2 black, L3 red); the wires keep clear of the combs (R14).
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('flat');
    documentState.docVer++;
    const P_ = S.x.panel;
    const mk = (k, g, row) => ({ id: uid(), k, r: MODL[k].r, g: g || [], label: '', row });
    S.elec.groups = [1, 2, 3, 4, 5, 6].map(n => ({ n, name: 'гр' + n, brk: 'C16', cable: 'ВВГнг(А)-LS 3×2,5' }));
    // phases by hand (the loads of the demo devices do not matter here): 1 2 3 on L1 L2 L3, 4 5 6 on L1 L2 L3
    S.elec.groups.forEach((g, i) => (g.ph = (i % 3) + 1));
    const main = mk('mcb4', [], 0);
    const brk = [1, 4, 2, 5, 3, 6].map(n => mk('mcb1', [n], 1));
    const nb = mk('nbus', [], 2),
      pe = mk('pebus', [], 2);
    P_.auto = false;
    P_.box = 36;
    P_.mods = [main, ...brk, nb, pe];
    P_.wires = [];
    delete P_.comb;
    delete P_.feedIn;
    documentState.docVer++;
    ok(panelIs3ph(), 'the main 3P+N makes the input three-phase');
    let W = panelWires();
    // the input: L1 L2 L3 to the poles 1–3, N to the pole 4
    const inp = W.filter(w => w.a && w.a.input);
    const inL = inp.filter(w => w.c === 'L');
    ok(inL.length === 3 && inL.every(w => w.b === `${main.id}|${w.ph - 1}|t`) && inL.map(w => w.ph).join() === '1,2,3', 'the input L1 L2 L3 on the poles 1–3');
    ok(inp.some(w => w.c === 'N' && w.b === `${main.id}|3|t`), 'the input N on the pole 4');
    // the single-phase combs: the order 1 4 | 2 5 | 3 6 gives three runs of one phase each, fed once from the pole of the phase
    let runs = panelCombRuns();
    ok(runs.length === 3 && runs.every(c => c.ph === 1 && c.ids.length === 2), 'three 1P runs of one phase: ' + JSON.stringify(runs.map(c => c.ids.length)));
    const feeds = () => W.filter(w => w.c === 'L' && typeof w.a === 'string' && w.a.startsWith(main.id + '|') && typeof w.b === 'string');
    let F = feeds();
    ok(F.length === 3, 'one feed per run: ' + F.length);
    for (const w of F) {
      const m = P_.mods.find(q => w.b.startsWith(q.id + '|'));
      const ph = S.elec.groups.find(g => g.n === m.g[0]).ph;
      ok(w.ph === ph && w.a === `${main.id}|${ph - 1}|b`, 'the feed from the pole of the phase L' + ph);
      ok(w.fi === true, 'the feed of a comb is marked');
    }
    // the outgoing lines carry the phase of the group
    for (const w of W.filter(w => w.b && w.b.exit && w.c === 'L')) ok(w.ph === S.elec.groups.find(g => g.n === w.g).ph, 'the line out of group ' + w.g + ' on its phase');
    // the drawing: the colour of the phase
    let plan = pfPlan(panelLayout());
    for (const q of plan.wires.filter(q => q.w.c === 'L')) ok(q.col === PANEL_CORE['L' + q.w.ph].col, 'the colour of L' + q.w.ph);
    ok(new Set(plan.wires.filter(q => q.w.c === 'L').map(q => q.col)).size === 3, 'yellow, black and red on the drawing');
    // ---- the 3P comb over the row: the phase of the tooth, one feed per phase
    P_.comb = { 1: '3p' };
    documentState.docVer++;
    runs = panelCombRuns();
    ok(runs.length === 1 && runs[0].ph === 3 && runs[0].ids.length === 6, 'one 3P run');
    const mph = panelModPhases();
    ok(brk.map(m => mph.get(m.id)).join() === '1,2,3,1,2,3', 'the teeth L1 L2 L3 by turns: ' + brk.map(m => mph.get(m.id)));
    W = panelWires();
    F = feeds();
    ok(F.length === 3 && F.map(w => w.ph).sort().join() === '1,2,3', 'the 3P comb is fed by three wires: ' + F.map(w => w.ph));
    ok(F.every(w => w.b === `${brk[w.ph - 1].id}|0|t` && w.a === `${main.id}|${w.ph - 1}|b`), 'each to the first breaker of its phase');
    // groups 4, 5, 6 were set to L1 L2 L3 but stand on the teeth of other phases
    const warn = panelChecks().filter(c => /стоит на зубе/.test(c.t));
    ok(warn.length === 4, 'the breakers on a tooth of another phase are reported: ' + warn.map(c => c.t).join(' | '));
    // «авто» groups take the phase of the tooth without a warning
    S.elec.groups.forEach(g => delete g.ph);
    documentState.docVer++;
    ok(panelChecks().filter(c => /стоит на зубе/.test(c.t)).length === 0, 'no warning for the auto groups');
    const gp = groupPhases(groupStats());
    ok(brk.every(m => gp.ph.get(m.g[0]) === panelModPhases().get(m.id)), 'the auto groups take the phase of their tooth (the diagram agrees)');
    // no wire through the combs (R14)
    const ck = panelWireClash();
    ok(!ck.some(c => c.kind === 'comb'), 'no wire through a comb: ' + JSON.stringify(ck.filter(c => c.kind === 'comb')).slice(0, 300));
    // ---- a single-phase input: every L is L1 (as before)
    P_.mods[0] = mk('main2', [], 0);
    delete P_.comb;
    documentState.docVer++;
    ok(!panelIs3ph(), 'single-phase');
    W = panelWires();
    ok(W.filter(w => w.c === 'L').every(w => w.ph === 1), 'all L on L1');
    ok(panelCombRuns().length === 1, 'one 1P comb over the row (no phases to cut)');
    // a wire by hand with the core L2 is L of the phase 2; an old 'L' takes the phase of its device
    P_.wires = [
      { a: `${brk[0].id}|0|b`, b: { exit: { x: 200 } }, c: 'L2' },
      { a: `${brk[1].id}|0|b`, b: { exit: { x: 206 } }, c: 'L' }
    ];
    W = panelWires();
    const man = W.filter(w => w.man != null);
    ok(man[0].c === 'L' && man[0].ph === 2 && man[1].ph === 1, 'the cores by hand: ' + JSON.stringify(man.map(w => [w.c, w.ph])));
    ok(Object.keys(PWNAME).join() === 'L1,L2,L3,N,PE,X' && /жёлтый/.test(PWNAME.L1) && /чёрный/.test(PWNAME.L2) && /красный/.test(PWNAME.L3), 'the choice of the core: ' + Object.values(PWNAME));
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
