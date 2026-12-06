// v59.88: screen rotation of the 2D plan (ПОВОРОТЭКРАНА): only the screen turns — w2s / s2w carry the angle, S keeps its
// data (apart from the view state S.x.vrot); [Линия] makes a line horizontal; ortho, grid and polar tracking follow the
// axes of the screen; a new text gets the angle minus the screen angle; fit, picking, box selection and culling work in
// the turned view; sheets and exports are not turned; undo keeps the angle
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, m, e = 1e-6) => ok(Math.abs(a - b) < e, `${m}: ${a} vs ${b}`);
    sample('villa');
    changed();
    modes.ortho = false;
    zoomExtents();
    const docNoView = () => {
      const o = JSON.parse(snapshot());
      if (o.x) delete o.x.vrot;
      return JSON.stringify(o);
    };
    const doc0 = docNoView(),
      ents0 = JSON.stringify(S.ents),
      ids0 = S.ents.map(e => e.id).join();
    const D = Math.PI / 180;

    // 1. w2s / s2w are inverse at 30°, the pivot is the screen centre
    viewRotSet(30 * D);
    ok(Math.abs(view.a - 30 * D) < 1e-12, 'the angle is set');
    for (const p of [P(0, 0), P(1234, -5678), P(-9000, 4000), P(view.x, view.y)]) {
      const s = w2s(p),
        q = s2w(s.x, s.y),
        s2 = w2s(q);
      near(q.x, p.x, 'w2s/s2w x', 1e-6);
      near(q.y, p.y, 'w2s/s2w y', 1e-6);
      near(s2.x, s.x, 'w2s(s2w(p)) x');
    }
    const c0 = w2s(P(view.x, view.y));
    near(c0.x, W / 2, 'the view centre stays at the screen centre x');
    near(c0.y, H / 2, 'the view centre stays at the screen centre y');
    // the model is turned counter-clockwise: the world +X goes up-right on the screen
    const ox = w2s(P(view.x + 1000, view.y)),
      oy = w2s(P(view.x, view.y + 1000));
    ok(ox.y < c0.y && ox.x > c0.x, 'world +X is turned counter-clockwise');
    ok(oy.x < c0.x && oy.y < c0.y, 'world +Y is turned counter-clockwise');

    // 2. the document is not changed (apart from the view state), the angle is stored with the level
    ok(docNoView() === doc0, 'S is the same with the screen turned');
    ok(S.x.vrot && Math.abs(S.x.vrot[1] - 30 * D) < 1e-12, 'the angle is stored in S.x.vrot of the level');

    // 3. a frame is drawn in the turned screen, the canvas is not left turned
    render();
    ok(!rotState.ctx, 'the rotated drawing is closed after the frame');

    // 4. [Линия]: a line becomes horizontal on the screen
    viewRotSet(0);
    const ln = addEnt({ type: 'line', a: P(-3000, 20000), b: P(2000, 22500), layer: ensureLayer('0') });
    zoomExtents();
    startCmd('rotscr');
    ok(commandsState.cmd && commandsState.cmd.name === 'rotscr', 'the command starts');
    cin.value = 'линия';
    submit();
    deliverPoint(mid(ln.a, ln.b));
    ok(!commandsState.cmd, 'the command ends after the click');
    near(w2s(ln.a).y, w2s(ln.b).y, 'the picked line is horizontal on the screen', 1e-6);
    ok(Math.abs(view.a) > 0.1, 'the screen is turned');
    S.ents.splice(S.ents.indexOf(ln), 1);
    documentState.docVer++;

    // 5. numbers, [+90], [−90], [Сброс]
    const run = s => {
      startCmd('rotscr');
      cin.value = s;
      submit();
    };
    run('30');
    near(view.a, 30 * D, 'angle by number');
    run('+90');
    near(view.a, 120 * D, '+90');
    run('−90');
    near(view.a, 30 * D, '−90');
    run('Сброс');
    ok(view.a === 0 && S.x.vrot[1] === 0, 'reset returns 0');
    const o0 = w2s(P(1000, 2000)),
      o1 = P((1000 - view.x) * view.k + W / 2, H / 2 - (2000 - view.y) * view.k);
    near(o0.x, o1.x, 'at 0° w2s is the plain transform x');
    near(o0.y, o1.y, 'at 0° w2s is the plain transform y');

    // 6. ortho: the segment is horizontal or vertical on the screen
    viewRotSet(30 * D);
    modes.ortho = true;
    modes.osnap = false;
    modes.otrack = false;
    startCmd('line');
    deliverPoint(P(1000, 1000));
    const bs = w2s(P(1000, 1000));
    for (const [dx, dy] of [
      [140, 37],
      [-60, 190],
      [-170, -20]
    ]) {
      const r = resolvePoint(bs.x + dx, bs.y + dy);
      ok(r.ortho, 'ortho is applied');
      const e = w2s(r.p);
      ok(
        Math.abs(e.y - bs.y) < 1e-6 || Math.abs(e.x - bs.x) < 1e-6,
        `the ortho segment is horizontal or vertical on the screen (${dx},${dy})`
      );
      ok(Math.abs(e.x - bs.x) + Math.abs(e.y - bs.y) > 1, 'the point moved');
    }
    // polar tracking follows the screen axes
    modes.ortho = false;
    modes.polar = true;
    documentState.polarInc = 90;
    const tl = resolvePoint(bs.x + 200, bs.y + 3);
    ok(tl.track, 'a polar track is found');
    const te = w2s(tl.p);
    near(te.y, bs.y, 'the polar track runs along the screen horizontal', 1e-6);
    // the grid snap: a node of the grid of the screen
    modes.polar = false;
    modes.snap = true;
    const gs = resolvePoint(bs.x + 213, bs.y + 117);
    const gf = toFrame(gs.p),
      st = gridStep();
    near(gf.x / st, Math.round(gf.x / st), 'the grid node x (screen axes)', 1e-6);
    near(gf.y / st, Math.round(gf.y / st), 'the grid node y (screen axes)', 1e-6);
    modes.snap = false;
    // @dx,dy and @d<a count along the screen axes
    for (const t of ['@100,0', '@100<0']) {
      const q = parsePoint(t, P(1000, 1000)),
        e = w2s(q);
      near(e.y, bs.y, `${t}: horizontal on the screen`, 1e-6);
      near(e.x - bs.x, 100 * view.k, `${t}: 100 mm to the right on the screen`, 1e-6);
    }
    endCmd();

    // 7. a new text is horizontal on the turned screen: its angle is minus the screen angle
    ok(Math.abs(newAnnoRot() + 30 * D) < 1e-12, 'a new annotation angle is −30°');
    const nBefore = S.ents.length;
    textEditor({ p: P(500, 500) });
    TEST_ELS['#teTx'].value = 'Проба';
    TEST_ELS['#teOk'].onclick();
    const tx = S.ents[S.ents.length - 1];
    ok(S.ents.length === nBefore + 1 && tx.type === 'text', 'the text is added');
    near(tx.rot, -30 * D, 'the new text has the angle −30° in the model');
    const ts = textBoxE(tx).map(w2s);
    near(ts[0].y, ts[1].y, 'the new text is horizontal on the screen', 1e-6);
    // a callout turned the same way
    const nt = addEnt({
      type: 'note',
      p: P(2000, 2000),
      a: P(2500, 2600),
      text: 'AB\nCD',
      rot: -30 * D,
      layer: ensureLayer('Аннотации')
    });
    const nb = prims(nt)[1];
    near(w2s(nb.a).y, w2s(nb.b).y, 'the callout box is horizontal on the screen', 1e-6);
    ok(entDist(nt, P(2000, 2000)) === 0, 'a callout is hit inside its turned box');
    render();
    S.ents.splice(S.ents.indexOf(nt), 1);
    S.ents.splice(S.ents.indexOf(tx), 1);
    documentState.docVer++;
    ok(JSON.stringify(S.ents) === ents0, 'the elements are back to the start');

    // 8. fit: all points inside the screen, the turned box is filled
    for (const deg of [30, 90, -45]) {
      viewRotSet(deg * D);
      zoomExtents();
      const pts = S.ents.filter(visible).flatMap(e => samplePts(e));
      let x0 = 1e9,
        y0 = 1e9,
        x1 = -1e9,
        y1 = -1e9;
      for (const p of pts) {
        const s = w2s(p);
        x0 = Math.min(x0, s.x);
        x1 = Math.max(x1, s.x);
        y0 = Math.min(y0, s.y);
        y1 = Math.max(y1, s.y);
      }
      ok(
        x0 >= -0.5 && y0 >= -0.5 && x1 <= W + 0.5 && y1 <= H + 0.5,
        `zoomExtents fits at ${deg}° (${x0 | 0} ${y0 | 0} ${x1 | 0} ${y1 | 0})`
      );
      ok(x1 - x0 > W * 0.5 - 1 || y1 - y0 > H * 0.5 - 1, `zoomExtents fills the screen at ${deg}°`);
      const one = S.ents.filter(e => e.type === 'wall' && visible(e)).slice(0, 2);
      ok(zoomToEnts(one), 'zoomToEnts works');
      for (const p of one.flatMap(e => samplePts(e))) {
        const s = w2s(p);
        ok(s.x >= 0 && s.x <= W && s.y >= 0 && s.y <= H, `zoomToEnts keeps the elements on the screen at ${deg}°`);
      }
    }

    // 9. picking at the cursor in the turned view; box selection by the screen rectangle
    for (const deg of [30, 90]) {
      viewRotSet(deg * D);
      zoomExtents();
      const walls = S.ents.filter(e => e.type === 'wall' && visible(e));
      let hit = 0;
      for (const w of walls.slice(0, 12)) {
        const s = w2s(mid(w.a, w.b));
        const p = pickEnt(s.x, s.y);
        if (p) hit++;
        ok(!p || p.type, 'picked something');
      }
      ok(hit >= 6, `pickEnt finds the element under the cursor at ${deg}° (${hit})`);
      const w = walls[0],
        sc = w2s(mid(w.a, w.b));
      ok(pickEnt(sc.x, sc.y), 'the wall is picked at its own point');
      const a = w2s(w.a),
        b = w2s(w.b);
      selClear();
      pickingState.box = { s: P(Math.min(a.x, b.x) - 4, Math.min(a.y, b.y) - 4), e: P(0, 0), down: true };
      finishBox(Math.max(a.x, b.x) + 4, Math.max(a.y, b.y) + 4, false);
      ok(S.sel.has(w.id), `the window box selects the element at ${deg}°`);
      selClear();
    }

    // 10. culling goes by the turned rectangle
    viewRotSet(30 * D);
    zoomExtents();
    const far = addEnt({
      type: 'note',
      p: P(view.x + 400000, view.y),
      a: P(view.x + 400000, view.y + 100),
      text: 'x',
      layer: ensureLayer('Аннотации')
    });
    const kept = cullScreen(S.ents.filter(visible), null);
    ok(!kept.includes(far), 'an element far outside the screen is culled');
    ok(kept.length >= S.ents.filter(visible).length - 5, 'what is on the screen is kept');
    S.ents.splice(S.ents.indexOf(far), 1);

    // 11. sheets and exports are not turned
    viewRotSet(30 * D);
    const old = swapWH(800, 600, 1);
    const sp = w2s(P(view.x + 1000, view.y + 500));
    near(sp.x, 1000 * view.k + 400, 'off-screen: not turned x');
    near(sp.y, 300 - 500 * view.k, 'off-screen: not turned y');
    swapWH(...old);
    ok(w2s(P(view.x + 1000, view.y + 500)).y !== sp.y, 'the plan is turned again after the off-screen render');
    docView.vp = 'P1';
    near(w2s(P(view.x + 1000, view.y)).y, H / 2, 'a sheet is not turned', 1e-6);
    docView.vp = null;

    // 12. the angle is a view: undo does not change it
    viewRotSet(45 * D);
    pushUndo();
    addEnt({ type: 'line', a: P(0, 0), b: P(1000, 1000), layer: ensureLayer('0') });
    changed();
    undo();
    near(view.a, 45 * D, 'undo keeps the screen angle');
    ok(Math.abs(S.x.vrot[1] - 45 * D) < 1e-12, 'the stored angle follows the live one after undo');

    // 13. the reset returns the plain view
    viewRotSet(0);
    ok(view.a === 0 && viewAng() === 0, 'reset: the angle is 0');
    ok(S.ents.map(e => e.id).join() === ids0, 'the same elements after all');
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL ' + e.message + '\n' + (e.stack || ''));
  }
}, 50);
