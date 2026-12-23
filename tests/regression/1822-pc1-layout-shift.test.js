// TASK-pc1, дополнение владельца 2026-12-23 «Нужны оба варианта»: труба на стойке под стыком листов — кнопка «Сдвинуть трубу на N мм» и кнопка «Сдвинуть
// раскладку на N мм» (стойки вместе с листами, свойство стены gko; building/walls/frame-shift.js). Две трубы в одной стене, случай «сдвига нет», сброс, undo.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ': ' + JSON.stringify(a) + ' ≠ ' + JSON.stringify(b));
    window.__legacySample = false;
    await new Promise(r => setTimeout(r, 300));
    const bump = () => documentState.docVer++;
    const T = (id, t) => {
      S.wtypes = S.wtypes.filter(x => x.id !== id);
      S.wtypes.push({ id, kind: 'knauf', step: 600, sa: 'ГКЛ', sb: 'ГКЛ', ins: false, auto: true, ...t });
    };
    T('t111', { sys: 'С111', prof: 75 });
    T('t112', { sys: 'С112', prof: 75 });
    let w;
    const scene = (xs, L = 4800, wt = 't111') => {
      S.ents.length = 0;
      bump();
      w = addEnt({ type: 'wall', a: P(0, 0), b: P(L, 0), th: 100, h: 2700, z: 0, wt, layer: 'Стены' });
      syncWalls();
      const es = xs.map(x => addEnt({ type: 'pipe', sys: 'k', mat: 'ПВХ', d: 50, pts: [{ x, y: 0, z: 0 }, { x, y: 0, z: 2700 }], z: 0, slope: 0, layer: 'Сантехника' }));
      bump();
      return es;
    };
    const iss = e => {
      bump();
      return validate().filter(i => i.id === e.id && /стойк/.test(i.msg));
    };
    const caps = i => (i.acts || []).map(a => a.l);
    /** Every joint of the sheets is on a stud, the pitch ≤ 600, the pipes are clear by `gap`. */
    const sound = (es, gap) => {
      const G = gklWall(byId(w.id));
      const xs = G.studs.map(s => s.x);
      for (let i = 1; i < xs.length; i++) ok(xs[i] - xs[i - 1] <= 600, 'the pitch ' + xs);
      for (const sd of G.sides)
        for (const ly of sd.layers) for (const p of ly.pieces) if (p.x0 > ly.sx0 + 1) ok(G.studs.some(s => p.x0 >= s.x - 10 && p.x0 <= s.x + 60), `a joint ${p.x0} of the side ${sd.side} off the studs ${xs}`);
      for (const e of es)
        for (const s of G.studs) {
          const [a, b] = s.dir > 0 ? [s.x, s.x + 50] : [s.x - 50, s.x];
          const x = byId(e.id).pts[0].x;
          ok(a - (x + 25) >= gap - 0.01 || x - 25 - b >= gap - 0.01, `the pipe ${x} at the stud ${a}…${b}`);
        }
      return G;
    };

    // ---------- 1. one pipe at a joint: both ways are offered; the least shift with 10 mm
    let [e] = scene([1210]);
    ok(!('gko' in w), 'no property in a new wall');
    const studs0 = gklWall(w).studs.map(s => s.x);
    let I = iss(e)[0];
    // the pipe asks for +45 or −75, but the first strip of the side А is as wide as the shift: not less than 150 mm (STRIP_MIN)
    ok(/^Сдвинуть трубу на 45 мм влево$/.test(caps(I)[0]) && caps(I).some(c => /^Сдвинуть раскладку на 150 мм \(/.test(c)), 'both buttons: ' + JSON.stringify(caps(I)));
    const lay = I.acts.find(a => /раскладку/.test(a.l));
    ok(/Листов: было \d+, станет \d+; кусков с подрезкой: было \d+, станет \d+/.test(lay.t), 'the price: ' + lay.t);
    eq(gklWall(w).studs.map(s => s.x), studs0, 'the program does not move the layout itself');
    const n0 = gklWall(w).sides.reduce((a, s) => a + s.layers.reduce((q, l) => q + l.count, 0), 0);
    const undo0 = documentState.undoS.length;
    lay.run();
    w = byId(w.id);
    e = byId(e.id);
    eq([w.gko, e.pts[0].x], [150, 1210], 'the layout is moved, the pipe stays');
    ok(documentState.undoS.length === undo0 + 1, 'one step of undo');
    eq(iss(e), [], 'solved');
    let G = sound([e], 10);
    eq([G.studs[0].x, G.studs[G.studs.length - 1].x], [0, 4800], 'the end studs stay');
    ok(G.studs.some(s => s.x === 1350) && !G.fit.moved, 'the studs go with the sheets');
    const n1 = G.sides.reduce((a, s) => a + s.layers.reduce((q, l) => q + l.count, 0), 0);
    ok(new RegExp(`Листов: было ${n0}, станет ${n1};`).test(lay.t), `the price is the real one: ${n0} → ${n1}, ` + lay.t);
    let sheets = 0;
    XT.wall.spec(w, (s, k, r, f) => {
      if (!/^Лист /.test(r.name)) return;
      const o = { q: 0, ids: [], ...r };
      f(o);
      sheets += o.q;
    });
    eq(sheets, n1, 'the specification by the new layout');
    ok(XT.wall.fields(w).some(f => f.k === 'gko' && f.num) && XT.wall.fields(w).some(f => f.xa && f.xa[0] === 'gko0'), 'the property and its reset');
    XT.wall.action(w, 'gko0');
    ok(!('gko' in byId(w.id)), 'the reset');
    undo();
    undo();
    ok(!('gko' in byId(w.id)) && iss(byId(e.id)).length === 1, 'undo');

    // ---------- 2. two pipes in one wall, both on studs under joints: one shift for both
    let es = scene([1210, 2460, 1960]);
    I = iss(es[0])[0];
    const c1 = caps(I).find(c => /раскладку/.test(c)),
      c2 = caps(iss(es[1])[0] || {}).find(c => /раскладку/.test(c));
    ok(c1 && (!c2 || c1 === c2), 'one shift: ' + c1 + ' / ' + c2);
    I.acts.find(a => a.l === c1).run();
    w = byId(w.id);
    // at +150 the stud 1950 would stand in the third pipe (1935…1985): the other way is free → −150
    eq(w.gko, -150, 'all the pipes are clear');
    eq([...iss(byId(es[0].id)), ...iss(byId(es[1].id))], [], 'both are solved');
    sound(es, 10);

    // ---------- 3. two layers, a door: the joints stay on the studs, the studs of the door stay
    es = scene([1210], 4800, 't112');
    const d = addEnt({ type: 'door', host: w.id, t: 3000, w: 900, h: 2100, kind: 'int', layer: 'Двери' });
    bump();
    const dj = () => gklWall(byId(w.id)).studs.filter(s => s.kind === 'door').map(s => s.x);
    const dj0 = dj();
    I = iss(es[0])[0];
    const a3 = (I.acts || []).find(a => /раскладку/.test(a.l));
    ok(a3 || /Раскладку стоек и листов не сдвинуть/.test(I.msg), 'a way or a reason: ' + JSON.stringify(I));
    if (a3) {
      a3.run();
      eq(dj(), dj0, 'the studs of the door stay');
      eq(iss(byId(es[0].id)), [], 'solved');
    }

    // ---------- 4. no shift: the pipes stand at every place of the pitch — no button, the reason in the text
    es = scene([610, 1310, 2010, 2710, 3410, 4110]);
    I = es.flatMap(iss);
    ok(I.length && I.every(i => !caps(i).some(c => /раскладку/.test(c)) && /Раскладку стоек и листов не сдвинуть: при любом сдвиге/.test(i.msg)), 'no shift: ' + JSON.stringify(I.map(i => [i.msg, caps(i)])));
    ok(I.some(i => caps(i).some(c => /^Сдвинуть трубу/.test(c))), 'the pipe can still be moved');
    // a pipe in the end stud: it stays whatever the shift is, the others get their button (pc2: sockets stand at such studs often)
    es = scene([20, 1210]);
    const left = iss(es[1])[0].acts.find(a => /раскладку/.test(a.l));
    ok(left && /крайней стойке, у проёма или примыкания, раскладка не освободит/.test(left.t), 'the button and what is left');
    ok(!caps(iss(es[0])[0]).some(c => /раскладку/.test(c)), 'the pipe in the end stud has no such button');

    // ---------- 5. the field: any number, 0 takes it away; the pitch is kept for every value
    scene([]);
    for (const v of [10, 49, 50, 300, -1, -580, 600]) {
      fieldSet(w, 'gko', String(v));
      bump();
      sound([], 0);
    }
    fieldSet(w, 'gko', '1250');
    eq(w.gko, 50, 'within one sheet');
    fieldSet(w, 'gko', '0');
    ok(!('gko' in w), '0 — no property');
    bump();
    const t0 = performance.now();
    es = scene([610, 1310, 2010, 2710, 3410, 4110], 12000);
    layoutShiftFor(w);
    console.log('T search ' + Math.round(performance.now() - t0) + ' ms');
    ok(performance.now() - t0 < 1500, 'the search is quick');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
