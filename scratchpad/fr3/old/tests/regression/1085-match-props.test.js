// fk2: tool «Копирование свойств» (КОПИРОВАТЬСВОЙСТВА): the rule of «alike objects» (likeEnt), what is copied (the properties of the panel, written by
// the writers of the panel) and what is not (place, text, links), the hold under the slab, one step of undo, the groups of properties.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    S.ceil = 2700;
    S.elec.eng = true;
    documentState.docVer++;
    const wt = S.wtypes[0].id;
    for (const [a, b] of [
      [P(0, 0), P(6000, 0)],
      [P(6000, 0), P(6000, 4000)],
      [P(6000, 4000), P(0, 4000)],
      [P(0, 4000), P(0, 0)]
    ])
      addEnt({ type: 'wall', a, b, th: 200, h: 2700, z: 0, wt, layer: 'Стены' });

    // ---------- A. the rule: pairs that may and that may not (15+ types) ----------
    const mk = o => addEnt(o);
    const spot = mk({ type: 'dev', kind: 'lspot', p: P(1000, 1000), rot: 0, z: 2400, group: 2, layer: 'Электрика' });
    const spot2 = mk({ type: 'dev', kind: 'lspot', p: P(2000, 1000), rot: 0, z: 2000, group: 3, layer: 'Электрика' });
    const sock = mk({ type: 'dev', kind: 'sock1', p: P(3000, 1000), rot: 0, z: 300, group: 2, layer: 'Электрика' });
    const sw = mk({ type: 'dev', kind: 'sw1', p: P(3500, 1000), rot: 0, z: 900, group: 2, layer: 'Электрика' });
    const dimA = mk({ type: 'dim', kind: 'al', a: P(0, 0), b: P(1000, 0), loc: P(0, 300), layer: 'Размеры' });
    const dimB = mk({ type: 'dim', kind: 'h', a: P(0, 500), b: P(1000, 500), loc: P(0, 800), layer: 'Размеры' });
    const dimC = mk({ type: 'dim', kind: 'al', a: P(0, 900), b: P(1000, 900), loc: P(0, 1200), layer: 'Размеры' });
    const t1 = mk({ type: 'text', p: P(100, 100), text: 'Один', h: 100, layer: 'Аннотации' });
    const t2 = mk({ type: 'text', p: P(100, 400), text: 'Два', h: 250, font: 'GOST', bold: true, layer: 'Аннотации' });
    const pH = mk({ type: 'pipe', sys: 'hvs', pts: [P(0, 2000), P(1000, 2000)], d: 20, layer: 'Водоснабжение' });
    const pG = mk({ type: 'pipe', sys: 'gvs', pts: [P(0, 2100), P(1000, 2100)], d: 20, layer: 'Водоснабжение' });
    const pK = mk({ type: 'pipe', sys: 'k', pts: [P(0, 2200), P(1000, 2200)], d: 50, layer: 'Канализация' });
    const ws = S.ents.filter(e => e.type === 'wall');
    const types = new Set(S.ents.map(e => e.type));
    const yes = [
      [spot, spot2, 'spot/spot'],
      [dimA, dimB, 'linear/aligned dim'],
      [dimA, dimC, 'dim/dim'],
      [t1, t2, 'text/text'],
      [pH, pG, 'cold/hot water'],
      [ws[0], ws[1], 'wall/wall']
    ];
    const no = [
      [spot, sock, 'spot/socket'],
      [sock, spot, 'socket/spot'],
      [sock, sw, 'socket/switch'],
      [pH, pK, 'water/sewer'],
      [pK, pG, 'sewer/water'],
      [dimA, t1, 'dim/text'],
      [t1, spot, 'text/spot'],
      [ws[0], spot, 'wall/spot']
    ];
    for (const [a, b, m] of yes) ok(likeEnt(a, b) && likeEnt(b, a), 'alike: ' + m);
    for (const [a, b, m] of no) ok(!likeEnt(a, b), 'not alike: ' + m);
    // every other type that the program draws: an object is alike to its own copy and to nothing of another type
    let nTypes = 0;
    for (const ty of Object.keys(XT)) {
      const e = S.ents.find(x => x.type === ty);
      if (!e) continue;
      nTypes++;
      const cp = JSON.parse(JSON.stringify(e));
      ok(likeEnt(e, cp), 'a copy is alike: ' + ty);
      for (const o of S.ents) if (o.type !== ty) ok(!likeEnt(e, o), `not alike: ${ty}/${o.type}`);
    }
    ok(nTypes >= 4 && types.size >= 5, 'the pairs cover types: ' + nTypes);
    // the rest of the types of the program: alike only within the type (a table of one hook, no chain in the command)
    for (const ty of Object.keys(XT)) ok(likeEnt({ type: ty }, { type: ty, kind: 'x' }) === (XT[ty].like ? !!XT[ty].like({ type: ty }, { type: ty, kind: 'x' }) : false), 'default rule: ' + ty);
    ok(Object.keys(XT).length >= 15, 'types checked: ' + Object.keys(XT).length);

    // ---------- B. what is copied and what is not ----------
    const snapP = e => JSON.stringify([e.p, e.rot, e.id, e.type, e.kind, e.host]);
    const p2 = snapP(spot2);
    spot.pw = 35;
    spot.layer = 'Электрика';
    spot2.layer = 'Освещение';
    const items = matchItems(spot);
    ok(items.some(i => i.k === 'pw') && items.some(i => i.k === 'group') && items.some(i => i.k === 'z'), 'the source offers pw, group, z');
    ok(!items.some(i => /^(px|py|rotd|swk)$/.test(i.k)), 'place and links are not offered');
    const u0 = documentState.undoS.length;
    const r = applyMatchProps(spot, [spot2]);
    ok(r.changed === 1 && r.alike === 1, 'one receiver changed: ' + JSON.stringify(r));
    ok(spot2.pw === 35 && spot2.group === 2, 'power and group copied: ' + spot2.pw + '/' + spot2.group);
    ok(spot2.layer === 'Электрика', 'the layer is copied');
    ok(snapP(spot2) === p2, 'place, turn, id, host did not change');
    ok(documentState.undoS.length === u0 + 1, 'one step of undo: ' + (documentState.undoS.length - u0));
    undo();
    ok(spot2.pw !== 35 || S.ents.find(e => e.id === spot2.id).pw !== 35, 'undo returns it in one step');
    const spot2b = S.ents.find(e => e.id === spot2.id);
    ok(spot2b.group === 3 && spot2b.layer === 'Освещение', 'the undo returned group and layer');

    // text: the style is copied, the text and the place are not
    const tx = t2.text,
      tp = JSON.stringify(t2.p);
    const rt = applyMatchProps(S.ents.find(e => e.id === t1.id), [S.ents.find(e => e.id === t2.id)]);
    const T2 = S.ents.find(e => e.id === t2.id);
    ok(rt.changed === 1 && T2.h === 100, 'text height copied: ' + T2.h);
    ok(T2.text === tx && JSON.stringify(T2.p) === tp, 'the text and its place stay');
    undo();

    // a dimension: its own style
    const DA = S.ents.find(e => e.id === dimA.id);
    DA.ds = { end: 'tick', th: 5 };
    const rd = applyMatchProps(DA, [S.ents.find(e => e.id === dimB.id)]);
    const DB = S.ents.find(e => e.id === dimB.id);
    ok(rd.changed === 1 && DB.ds && DB.ds.th === 5, 'the style of the dimension copied: ' + JSON.stringify(DB.ds));
    ok(DB.kind === 'h' && JSON.stringify(DB.a) === JSON.stringify(P(0, 500)), 'kind and geometry of the dimension stay');
    undo();

    // a wall: the type; the length / place stay
    const W0 = S.ents.filter(e => e.type === 'wall');
    const other = S.wtypes.find(t => t.id !== wt);
    if (other) {
      W0[0].wt = other.id;
      const a1 = JSON.stringify(W0[1].a);
      const rw = applyMatchProps(W0[0], [W0[1]]);
      ok(rw.changed === 1 && S.ents.find(e => e.id === W0[1].id).wt === other.id, 'wall type copied');
      ok(JSON.stringify(S.ents.find(e => e.id === W0[1].id).a) === a1, 'the end of the wall stays');
      undo();
    }

    // ---------- C. the writers of the panel: the hold under the slab works ----------
    // the room has no slab yet: one at 2800, 200 thick (underside 2600)
    addEnt({ type: 'slab', pts: [P(0, 0), P(6000, 0), P(6000, 4000), P(0, 4000)].map(p => P(p.x, p.y)), th: 200, z: 2800, role: 'ceil', name: 'Плита потолка', layer: 'Перекрытия' });
    documentState.docVer++;
    const SP = S.ents.find(e => e.id === spot.id),
      SQ = S.ents.find(e => e.id === spot2.id);
    SP.z = 2600;
    SQ.z = 1500;
    SP.z = 2900;
    const setCalls = [];
    const set0 = XT.dev.set;
    XT.dev.set = (e, k, raw) => (setCalls.push(k), set0(e, k, raw));
    const rz = applyMatchProps(SP, [SQ], ['height']);
    XT.dev.set = set0;
    ok(setCalls.includes('z'), 'the height goes through XT.dev.set (the writer of the panel): ' + setCalls);
    ok(rz.changed === 1, 'the height is copied');
    const under = 2600;
    ok(devZEff(SQ) <= under, 'held under the slab: ' + devZEff(SQ));
    ok(SQ.z > 1500, 'the height moved: ' + SQ.z);
    undo();

    // ---------- D. the groups ----------
    const A = S.ents.find(e => e.id === spot.id),
      B = S.ents.find(e => e.id === spot2.id);
    A.pw = 77;
    A.layer = 'Электрика';
    B.layer = 'Освещение';
    B.pw = 10;
    const rg = applyMatchProps(A, [B], ['layer']);
    ok(rg.changed === 1 && B.layer === 'Электрика' && B.pw === 10, 'only the layer: ' + B.layer + '/' + B.pw);
    ok(matchGroupsOf(A).includes('elec') && matchGroupsOf(A).includes('layer'), 'the groups of the source');
    ok(!matchGroupsOf(t1).includes('elec') && matchGroupsOf(t1).includes('style'), 'a text has the style group, no electrics');
    undo();
    const rn = applyMatchProps(A, [B], []);
    ok(rn.changed === 0, 'no group — nothing');

    // ---------- E. the command: a click on an object not alike gives the message and changes nothing ----------
    const c = mkMatchProps();
    commandsState.cmd = c;
    c.pickEnts([S.ents.find(e => e.id === spot.id)], 'click');
    ok(c.srcEnt() && c.srcEnt().id === spot.id, 'the first click is the source');
    const stepsBefore = documentState.undoS.length;
    c.pickEnts([S.ents.find(e => e.id === sock.id)], 'click');
    ok(documentState.undoS.length === stepsBefore, 'a refused click makes no step');
    ok(c.cursorFor(S.ents.find(e => e.id === sock.id)) === 'not-allowed', 'the cursor forbids');
    ok(c.cursorFor(S.ents.find(e => e.id === spot2.id)) === '', 'the cursor allows the alike');
    ok(/\[Настройки\]/.test(c.prompt()), 'the prompt offers the settings');
    commandsState.cmd = null;
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL', e.message, e.stack);
  }
}, 50);
