// v59.86: on-screen hiding of objects (СКРЫТЬ, СКРЫТЬОСТАЛЬНОЕ, СКРЫТЬВСЁ, ВЕРНУТЬВСЁ, ПОКАЗАТЬВЫДЕЛЕННОЕ): hidden objects are
// neither drawn nor picked (plan, 3D), the rest is faded and not picked; the document, the history, the specification and
// the checks stay as they were; sheets and exports draw everything; «Показать выделенное» fits the selection on screen
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('modern');
    changed();
    wsView.all = true;
    zoomExtents();
    if (!V3.inited) init3D();
    sceneState.viewMode = '3d';
    sync3D(true);
    const run = name => startCmd(name); // the same path as the buttons, the menu and the command line
    const specRows = () => {
      const rows = [];
      for (const e of S.ents)
        if (XT[e.type] && XT[e.type].spec) XT[e.type].spec(e, (s_, k, init) => rows.push([init.name, k, init.unit]));
      return JSON.stringify(rows);
    };
    const issues = () => {
      documentState.docVer++;
      return JSON.stringify(validate().map(i => [i.id, i.lvl, i.msg]));
    };
    // what the frame draws: through drawEnt (elements) and drawWallDetail (walls), with the alpha at the draw time
    const drawn = new Map();
    const d0 = drawEnt,
      w0 = drawWallDetail;
    drawEnt = function (e) {
      ctx.globalAlpha = 1;
      const r = d0.apply(this, arguments);
      drawn.set(e.id, ctx.globalAlpha);
      return r;
    };
    drawWallDetail = function (w) {
      drawn.set(w.id, drawn.get(w.id) ?? 1);
      return w0.apply(this, arguments);
    };
    const frame = () => {
      drawn.clear();
      render();
      return drawn;
    };
    // the targets: a wall and a piece of furniture that are picked at their own point
    const aim = e => {
      const p = e.p || mid(e.a, e.b);
      const s = w2s(p);
      return { p, s, hit: () => pickEnt(s.x, s.y) };
    };
    const walls = S.ents.filter(e => e.type === 'wall' && visible(e));
    const wall = walls.find(w => aim(w).hit() === w);
    const items = S.ents.filter(e => e.type === 'inst' && visible(e) && in2d(e));
    const item = items.find(e => aim(e).hit() === e);
    ok(wall && item, 'there is a wall and an item that are picked at their own point');
    const other = items.find(e => e !== item && aim(e).hit() === e);
    ok(other, 'there is a second item');
    ok(V3.objs.get(item.id) && V3.objs.get(wall.id), 'the targets are in the 3D scene');
    const vis3 = id => V3.objs.get(id).obj.visible;
    const ghost3 = id => {
      let g = false,
        n = 0;
      V3.objs.get(id).obj.traverse(m => {
        if (m.isMesh && m.userData.base) {
          n++;
          if (m.material === ghostMat()) g = true;
        }
      });
      return n > 0 && g;
    };
    const wait = (f, then, t0 = Date.now()) =>
      f() ? then() : Date.now() - t0 > 20000 ? console.log('FAIL timeout') : setTimeout(() => wait(f, then, t0), 10);

    let doc0 = snapshot(),
      ents0 = JSON.stringify(S.ents),
      rows0 = specRows(),
      iss0 = issues(),
      undo0 = documentState.undoS.length,
      docVer0 = documentState.docVer;
    const f0 = new Map(frame());
    ok(f0.has(item.id) && f0.has(wall.id), 'before: the item and the wall are drawn');
    ok(f0.get(item.id) === 1, 'before: not faded');
    ok(vis3(item.id) && vis3(wall.id), 'before: visible in 3D');

    /* 1. СКРЫТЬ: the selected ones are neither drawn nor picked; layers stay */
    const layers0 = JSON.stringify(S.layers);
    selSet([item.id, wall.id]);
    run('hidesel');
    ok(hideState.hid.has(item.id) && hideState.hid.has(wall.id), 'hidden: in the state');
    ok(!S.sel.has(item.id) && !S.sel.has(wall.id), 'hidden: no longer selected');
    const f1 = frame();
    ok(!f1.has(item.id) && !f1.has(wall.id), 'hidden: not drawn on the plan');
    ok(f1.has(other.id), 'hidden: the others are drawn');
    ok(aim(item).hit() !== item && aim(wall).hit() !== wall, 'hidden: not picked');
    ok(!pickable(item) && !pickable(wall), 'hidden: not pickable');
    ok(!vis3(item.id) && !vis3(wall.id), 'hidden: invisible in 3D');
    ok(vis3(other.id), 'hidden: the others are visible in 3D');
    ok(JSON.stringify(S.layers) === layers0, 'layers did not change');
    // the sheet / the export draw the whole model
    drawn.clear();
    drawModel({ plain: true, noLv: true });
    ok(drawn.has(item.id) && drawn.has(wall.id), 'sheet drawing (plain) shows the hidden objects');
    ok(hideState.skip === 0, 'the sheet drawing left the state as it was');
    // a 3D view for a sheet shows everything and restores the hiding
    hide3Pause();
    ok(vis3(item.id) && vis3(wall.id), '3D view for a sheet: shown');
    hide3Resume();
    ok(!vis3(item.id) && !vis3(wall.id), 'after the sheet view: hidden again');
    // the document, the history, the specification and the checks are untouched
    ok(snapshot() === doc0, 'hidden: the document is the same (JSON)');
    ok(documentState.undoS.length === undo0, 'hidden: no undo step');
    ok(documentState.docVer === docVer0, 'hidden: no document version bump');
    ok(specRows() === rows0, 'hidden: the specification is the same');
    ok(issues() === iss0, 'hidden: the checks are the same');
    ok(hideCounts().hidden >= 2, 'the plaque counts: ' + JSON.stringify(hideCounts()));

    /* 2. ВЕРНУТЬВСЁ: exactly as before */
    run('hideoff');
    ok(hideState.hid.size === 0 && hideState.dim.size === 0, 'restored: the state is empty');
    const f2 = frame();
    ok(f2.has(item.id) && f2.has(wall.id), 'restored: drawn again');
    ok(aim(item).hit() === item && aim(wall).hit() === wall, 'restored: picked again');
    ok(snapshot() === doc0 && specRows() === rows0, 'restored: the document and the specification are the same');
    ok(JSON.stringify(S.layers) === layers0, 'restored: layers are the same');

    wait(
      () => !sync3DBusy() && vis3(item.id) && vis3(wall.id),
      () => {
        try {
          /* 3. СКРЫТЬОСТАЛЬНОЕ: the selection as it is, the rest faded and not picked */
          selSet([item.id]);
          run('hideoth');
          ok(hideState.dim.size > 10 && !hideState.dim.has(item.id), 'isolated: the rest is faded');
          ok(S.sel.has(item.id), 'isolated: the selection stays');
          const f3 = frame();
          ok(f3.has(item.id) && f3.get(item.id) === 1, 'isolated: the selected is drawn as it is');
          ok(
            f3.has(other.id) && f3.get(other.id) < 0.5,
            'isolated: the rest is drawn faded (' + f3.get(other.id) + ')'
          );
          ok(f3.has(wall.id), 'isolated: the wall is not removed');
          ok(aim(other).hit() !== other, 'isolated: the faded are not picked');
          ok(aim(item).hit() === item, 'isolated: the selected is still picked');
          ok(
            vis3(other.id) && ghost3(other.id) && !ghost3(item.id),
            'isolated: 3D — the rest is a ghost, the selected is not'
          );
          ok(snapshot() === doc0 && specRows() === rows0, 'isolated: the document and the specification are the same');
          const c3 = hideCounts();
          ok(c3.dimmed === hideState.dim.size && c3.hidden === 0, 'isolated: counts ' + JSON.stringify(c3));
          // a deleted element's id is ignored; a new element with a free id is not hidden
          const n0 = hideState.dim.size;
          const tmp = addEnt({ type: 'text', p: P(0, 0), s: 'x', h: 200, rot: 0, layer: 'Текст' });
          ok(!scrDimmed(tmp), 'a new element is not faded');
          S.ents.splice(S.ents.indexOf(tmp), 1);
          ok(hideState.dim.size === n0, 'faded set unchanged by a new element');
          const gone = S.ents.find(e => e !== item && hideState.dim.has(e.id) && e.type === 'text');
          if (gone) {
            const c_ = hideCounts().dimmed;
            S.ents.splice(S.ents.indexOf(gone), 1);
            ok(hideCounts().dimmed === c_ - 1, 'a deleted element is not counted');
            ents0 = JSON.stringify(S.ents);
            rows0 = specRows();
          }
          // an id of another type (another project) does not match
          const fake = { id: item.id, type: 'wall' };
          ok(!scrHidden(fake) && !scrDimmed(fake), 'the same id of another type is ignored');

          /* 4. СКРЫТЬВСЁ: the field is empty */
          run('hideall');
          const f4 = frame();
          ok(f4.size === 0, 'hide all: nothing is drawn (' + f4.size + ')');
          ok(!S.ents.some(e => e.vp == null && pickable(e)), 'hide all: nothing is pickable');
          ok(
            S.ents.filter(e => e.vp == null).every(e => !V3.objs.get(e.id) || !vis3(e.id)),
            'hide all: nothing visible in 3D'
          );
          ok(
            JSON.stringify(S.ents) === ents0 && specRows() === rows0,
            'hide all: the elements and the specification are the same'
          );
          ok(hideCounts().hidden > 100, 'hide all: counted ' + hideCounts().hidden);

          /* 5. ВЕРНУТЬВСЁ after the three: as before */
          run('hideoff');
          ok(hideState.hid.size === 0 && hideState.dim.size === 0, 'all restored');
          const f5 = frame();
          ok(f5.has(item.id) && f5.has(other.id) && f5.get(other.id) === 1, 'all restored: drawn, not faded');
          ok(aim(other).hit() === other, 'all restored: picked');
          wait(
            () => !sync3DBusy() && V3.objs.get(other.id).obj.visible && !ghost3(other.id),
            () => {
              try {
                ok(vis3(item.id) && vis3(wall.id) && !ghost3(other.id), 'all restored: 3D as before');
                ok(JSON.stringify(S.ents) === ents0, 'all restored: the elements are the same');
                ok(hideCounts().hidden === 0 && hideCounts().dimmed === 0, 'no counts');

                /* 6. ПОКАЗАТЬВЫДЕЛЕННОЕ: the box of the object is inside the screen and fills it */
                sceneState.viewMode = 'plan';
                const far = S.ents.filter(e => e.type === 'wall')[0];
                selSet([far.id]);
                view.k = 0.002;
                view.x = 1e6;
                view.y = 1e6;
                const ins = (uiHooks.fitInsets && uiHooks.fitInsets()) || {};
                run('zoomsel');
                const pts = samplePts(far);
                const sc = pts.map(p => w2s(p));
                const x0 = Math.min(...sc.map(p => p.x)),
                  x1 = Math.max(...sc.map(p => p.x)),
                  y0 = Math.min(...sc.map(p => p.y)),
                  y1 = Math.max(...sc.map(p => p.y));
                ok(x0 >= 0 && y0 >= 0 && x1 <= W && y1 <= H, 'zoom to selection: the box is on screen');
                ok(
                  x0 >= (ins.left || 0) &&
                    x1 <= W - (ins.right || 0) &&
                    y0 >= (ins.top || 0) &&
                    y1 <= H - (ins.bottom || 0),
                  'zoom to selection: inside the free area'
                );
                ok(Math.max(x1 - x0, y1 - y0) > Math.min(W, H) * 0.4, 'zoom to selection: fills the screen');
                const mx = (x0 + x1) / 2,
                  my = (y0 + y1) / 2;
                ok(Math.abs(mx - W / 2) < W * 0.2 && Math.abs(my - H / 2) < H * 0.2, 'zoom to selection: centred');
                // two objects (a group): the box of both
                const two = S.ents.filter(e => e.type === 'wall').slice(0, 2);
                selSet(two.map(e => e.id));
                view.k = 0.002;
                run('zoomsel');
                for (const e of two)
                  for (const p of samplePts(e)) {
                    const s = w2s(p);
                    ok(s.x >= 0 && s.x <= W && s.y >= 0 && s.y <= H, 'zoom to a group: all points on screen');
                  }
                // nothing selected: the view stays
                selClear();
                const v1 = { ...view };
                run('zoomsel');
                ok(view.k === v1.k && view.x === v1.x, 'zoom to selection: nothing selected — the view stays');
                // the 3D camera aims at the object
                sceneState.viewMode = '3d';
                selSet([item.id]);
                V3.ctl.target.set(5e5, 5e5, 5e5);
                run('zoomsel');
                const t = V3.ctl.target;
                ok(Math.abs(t.x) < 5e5 && Math.abs(t.y) < 5e5, '3D: the camera is aimed at the object');
                // no commands left running, instant commands are not repeated by Enter
                ok(!commandsState.cmd, 'no command is left running');
                ok(!['hidesel', 'hideoth', 'hideall', 'hideoff', 'zoomsel'].includes(lastCmd), 'not repeated by Enter');
                ok(CMDS.hidesel.t === 'СКРЫТЬ' && CMDS.hideoff.t === 'ВЕРНУТЬВСЁ', 'command names');
                for (const [n, id] of [
                  ['СКРЫТЬ', 'hidesel'],
                  ['скрытьостальное', 'hideoth'],
                  ['СКРЫТЬВСЁ', 'hideall'],
                  ['вернутьвсё', 'hideoff'],
                  ['ПОКАЗАТЬВЫДЕЛЕННОЕ', 'zoomsel']
                ])
                  ok(resolveCmd(n) === id, 'command line: ' + n);
                ok(TT.hidesel && TT.hideoth && TT.hideall && TT.hideoff && TT.zoomsel, 'tooltips');
                ok(CMDHELP.hidesel && CMDHELP.zoomsel && CMDHELP.hideoff, 'help');
                sceneState.viewMode = 'plan';
                drawEnt = d0;
                drawWallDetail = w0;
                console.log('ALL OK');
              } catch (err) {
                console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
              }
            }
          );
        } catch (err) {
          console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
        }
      }
    );
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
