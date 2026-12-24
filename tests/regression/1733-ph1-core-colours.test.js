// ph1 (owner 2026-12-20: «цвет так же»): the colours of the wires of the panel in 3D are the ones of the front drawing — one table (PANEL_CORE):
// L1 yellow, L2 black, L3 red, N blue, PE yellow with green (the drawing — dashes, the 3D — bands), control brown; the names in the choice of the core
// of a wire drawn by hand come from the same table.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
    const sameCol = (c, h) => {
      const a = typeof c === 'string' ? hexRgb(c) : Array.from(c);
      const b = hexRgb(h);
      return a.every((v, i) => Math.abs(v - b[i]) < 0.02);
    };
    // the table: the colours of the sample of the owner
    ok(
      PANEL_CORE.L1.col === '#f2b705' && PANEL_CORE.L2.col === '#1d1d1f' && PANEL_CORE.L3.col === '#e02020',
      'L1 yellow, L2 black, L3 red'
    );
    ok(
      PANEL_CORE.N.col === '#1f6fd1' &&
        PANEL_CORE.PE.col === '#f2cf3a' &&
        PANEL_CORE.PE.alt === '#2e9e44' &&
        PANEL_CORE.X.col === '#8b5a2b',
      'N blue, PE yellow-green, control brown'
    );
    ok(
      Object.entries(PWNAME).every(([k, n]) => n === PANEL_CORE[k].n),
      'the choice of the core takes the names of the table'
    );
    ok(
      panelCoreOf({ c: 'L', ph: 2 }) === 'L2' &&
        panelCoreOf({ c: 'L' }) === 'L1' &&
        panelCoreOf({ c: 'PE' }) === 'PE' &&
        panelCoreOf({ c: 'zz' }) === 'X',
      'the core of a wire'
    );
    // a three-phase panel: a 3P comb gives L1 L2 L3, a control wire by hand
    sample('flat');
    documentState.docVer++;
    const P_ = S.x.panel;
    const mk = (k, g, row) => ({ id: uid(), k, r: MODL[k].r, g: g || [], label: '', row });
    S.elec.groups = [1, 2, 3].map(n => ({ n, name: 'гр' + n, brk: 'C16', cable: 'ВВГнг(А)-LS 3×2,5' }));
    const brk = [1, 2, 3].map(n => mk('mcb1', [n], 1));
    P_.auto = false;
    P_.box = 36;
    P_.mods = [mk('mcb4', [], 0), ...brk, mk('nbus', [], 2), mk('pebus', [], 2)];
    P_.comb = { 1: '3p' };
    P_.cover = false;
    P_.wires = [{ a: `${brk[0].id}|0|t`, b: `${brk[2].id}|0|t`, c: 'X' }];
    documentState.docVer++;
    const W = panelWires();
    const cores = new Set(W.map(w => panelCoreOf(w)));
    ok(
      ['L1', 'L2', 'L3', 'N', 'PE', 'X'].every(k => cores.has(k)),
      'every core is in the panel: ' + [...cores]
    );
    // 2D: the colour of every wire from the table
    const plan = pfPlan(panelLayout());
    for (const q of plan.wires) {
      const C = PANEL_CORE[panelCoreOf(q.w)];
      ok(q.col === C.col, '2D: ' + panelCoreOf(q.w) + ' ' + q.col);
      ok(C.alt ? q.dash === C.alt : !q.dash, '2D: PE dashes');
    }
    // 3D: the same colours (the tag carries the core)
    const e = { z: 1700, meshes: [] };
    panelMeshes(e);
    const wires = e.meshes.filter(m => /^Провод /.test(m.tag));
    for (const k of ['L1', 'L2', 'L3', 'N', 'PE', 'X']) {
      const ms = wires.filter(m => m.tag === 'Провод ' + k || m.tag === 'Провод ' + k + ' (свой)');
      ok(ms.length > 0, '3D: the wire ' + k);
      ok(
        ms.some(m => sameCol(m.color, PANEL_CORE[k].col)),
        '3D: ' + k + ' is ' + PANEL_CORE[k].col
      );
      ok(
        ms.every(
          m => sameCol(m.color, PANEL_CORE[k].col) || (PANEL_CORE[k].alt && sameCol(m.color, PANEL_CORE[k].alt))
        ),
        '3D: ' + k + ' has no other colour'
      );
    }
    ok(
      wires.some(m => m.tag === 'Провод PE' && sameCol(m.color, PANEL_CORE.PE.alt)),
      '3D: the green bands of PE'
    );
    // no colour of the old 3D table (L brown; its black of the other wires is the L2 of now)
    ok(!wires.some(m => sameCol(m.color, '#7a4a24')), '3D: the old brown L is gone');
    // the bands (em1): the tube of PE is cut into pieces of 24 mm of the two colours by turns — no second tube over it
    const mb = MB();
    wireTube(
      mb,
      [
        [0, 0, 0],
        [0, 0, 96]
      ],
      1.7,
      ['#f2cf3a', '#2e9e44'],
      6
    );
    const bd = mb
      .meshes()
      .map(m => [
        m.pos.length / 9,
        Math.min(...m.pos.filter((_, i) => i % 3 === 2)),
        Math.max(...m.pos.filter((_, i) => i % 3 === 2))
      ]);
    ok(JSON.stringify(bd) === '[[24,0,72],[24,24,96]]', 'the bands of PE: ' + JSON.stringify(bd));
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
