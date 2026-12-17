// v59.90: viewport windows of sheets «as in AutoCAD»: a double click enters the window of a plan, a section, a 3D view
// and an inserted drawing; inside the wheel zooms about the cursor and the middle button pans (a camera is orbited);
// leaving keeps the new place of the content in the data of the view (one undo step, in the file, in print); the scale
// from the list or free; the lock; the angle of the content with a still frame; the frame handles keep the content on the
// paper; a window of a complex shape clips its content; «Показать выделенное» fits the selection into the window;
// a view without the new fields opens as before
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, m, e = 1e-6) => ok(Math.abs(a - b) < e, `${m}: ${a} vs ${b}`);
    const D = Math.PI / 180;
    // the mock page has no images: a picture that «loads» at once
    globalThis.Image = class {
      set src(v) {
        this._s = v;
        setTimeout(() => this.onload && this.onload(), 0);
      }
    };
    sample('modern');
    changed();
    const sh = addSheet('Окна видов');
    sheetMode(true);
    ok(SHT.on && shCur() === sh, 'sheet mode on');
    const box = levelBox(LV().cur);
    const plan_ = addPlanVp(sh, { x: 25, y: 150, w: 150, h: 120, scale: 100, title: 'План' });
    const plan = { id: plan_.id };
    const se = addEnt({
      type: 'sect',
      a: P(box.x0 - 500, (box.y0 + box.y1) / 2),
      b: P(box.x1 + 500, (box.y0 + box.y1) / 2),
      name: '1-1',
      layer: 'Аннотации'
    });
    const sect_ = addCamVp(sh, { from: se.id, x: 190, y: 150, w: 100, h: 110 });
    const sect = { id: sect_.id };
    const c3_ = addCamVp(sh, { view: 'iso', x: 300, y: 150, w: 110, h: 110, style: 'lines' });
    const c3 = { id: c3_.id };
    const img_ = addImg(sh, { k: 'scheme' }, { x: 25, y: 20, w: 200, h: 110 });
    const img = { id: img_.id };
    documentState.docVer++;
    drawSheet(shCur(), { direct: true });
    drawSheet(shCur(), {});
    // the test canvas is a mock (its «recorder» flag is truthy): the cameras are fitted directly
    for (const c of [sect_, c3_]) camFor(c, camGeo(c));
    ok(sect_.src.tgt && c3_.src.tgt, 'the cameras are fitted before the test');
    const cen = it => ({ x: it.x + it.w / 2, y: it.y + it.h / 2 });
    const dbl = p => uiHooks.sheetDbl(scr(p).x, scr(p).y);
    const outside = P(8, 8);
    const state = it => JSON.stringify(it);
    const find = it => shCur().items.find(i => i.id === it.id);
    const pv0 = { ...view };
    // the paper does not move in this test: the screen place of a paper point
    const scr = p => ({ x: W / 2 + (p.x - pv0.x) * pv0.k, y: H / 2 - (p.y - pv0.y) * pv0.k });

    // 1. every kind: enter by a double click, zoom about the cursor, pan, leave; one undo returns
    const kinds = [
      ['план', plan],
      ['разрез', sect],
      ['3D-вид', c3],
      ['схема', img]
    ];
    for (const [name, it0] of kinds) {
      pushUndo();
      undo(); // the stack is clear of the earlier steps of this loop
      const before = state(find(it0));
      const undo0 = documentState.undoS.length;
      ok(dbl(cen(find(it0))), `${name}: the double click is taken`);
      ok(SHT.win === it0.id, `${name}: the window is active`);
      ok((name === 'план') === (SHT.ms === it0.id), `${name}: model space only for a plan`);
      const it = find(it0);
      near(SHT.pv.k, pv0.k, `${name}: the paper stays`);
      // the pointer is off the centre: the point under it stays under it
      const sx = scr(cen(it)).x + 60,
        sy = scr(cen(it)).y - 30;
      const q0 = s2w(sx, sy);
      zoomAt(sx, sy, 1.6);
      const q1 = s2w(sx, sy);
      near(q1.x, q0.x, `${name}: the point under the cursor x`, 2);
      near(q1.y, q0.y, `${name}: the point under the cursor y`, 2);
      ok(state(find(it0)) !== before, `${name}: the zoom is in the data of the view`);
      const mid = state(find(it0));
      panBy(40, -25);
      ok(state(find(it0)) !== mid, `${name}: the pan is in the data of the view`);
      const after = state(find(it0));
      // the wheel does not move the paper
      const pp = paperView();
      near(pp.k, pv0.k, `${name}: paper zoom unchanged`);
      near(pp.x, pv0.x, `${name}: paper x unchanged`, 1e-3);
      near(pp.y, pv0.y, `${name}: paper y unchanged`, 1e-3);
      ok(dbl(outside), `${name}: the double click outside leaves`);
      ok(SHT.win == null && SHT.ms == null, `${name}: left`);
      ok(state(find(it0)) === after, `${name}: the view remembers the place`);
      near(view.k, pv0.k, `${name}: the paper view after leaving`);
      ok(documentState.undoS.length === undo0 + 1, `${name}: one undo step for the whole stay`);
      undo();
      ok(state(find(it0)) === before, `${name}: one undo returns the view`);
      redo();
      ok(state(find(it0)) === after, `${name}: redo`);
      drawSheet(shCur(), { direct: true });
    }

    // 2. Esc leaves; nothing is written when nothing changed (no step, no change)
    {
      const n0 = documentState.undoS.length;
      dbl(cen(find(plan)));
      ok(SHT.win === plan.id, 'enter for Esc');
      ok(uiHooks.sheetEsc(), 'Esc leaves the window');
      ok(SHT.win == null, 'left by Esc');
      ok(documentState.undoS.length === n0, 'no undo step without a change');
    }

    // 3. the scale from the list and free: a plan, a section, a drawing
    for (const it0 of [plan, sect, img]) {
      const it = find(it0);
      pushUndo();
      ok(winScaleSet(it, 50), 'scale 1:50 is set');
      near(winInfo(it).N, 50, 'the scale 1:50');
      if (it.t === 'vp') near(it.scale, 50, 'it.scale = 50');
      ok(winScaleSet(it, 73.4), 'a free scale is set');
      near(winInfo(it).N, 73.4, 'the free scale', 1e-3);
      ok(VP_SCALES.includes(1) && VP_SCALES.includes(500), 'the list is 1:1 … 1:500');
    }

    // 4. the lock: zoom, pan, turn and fit do nothing; the frame handles work
    {
      const plan = find(plan_);
      plan.vlock = true;
      const s0 = state(plan);
      dbl(cen(plan));
      ok(SHT.win === plan.id, 'a locked view can be entered (the model is edited through it)');
      const sx = scr(cen(plan)).x + 20,
        sy = scr(cen(plan)).y;
      zoomAt(sx, sy, 2);
      panBy(30, 30);
      winRotSet(40 * D);
      zoomToEnts(S.ents.filter(e => e.type === 'wall').slice(0, 2));
      zoomExtents();
      ok(state(plan) === s0, 'the lock: nothing changed');
      near(view.k, vpModelView(plan, SHT.pv).k, 'the lock: the view is back', 1e-9);
      exitMS();
      ok(state(plan) === s0 && !winCur(), 'the lock: left');
      ok(!winFit(plan), 'the lock: fit refused');
      // the handles of the frame still work
      SHT.sel = plan.id;
      const hx = plan.x + plan.w,
        hy = plan.y + plan.h / 2;
      const w0 = plan.w;
      ok(uiHooks.sheetDown(scr({ x: hx, y: hy }).x, scr({ x: hx, y: hy }).y, {}), 'the handle is taken');
      uiHooks.sheetMove(scr({ x: hx + 12, y: hy }).x, scr({ x: hx + 12, y: hy }).y);
      uiHooks.sheetUp();
      near(plan.w, w0 + 12, 'the frame of a locked view is edited');
      plan.w = w0;
      delete plan.vlock;
    }

    // 5. the angle of the content: a plan, a section, a drawing; the frame and the sheet stay
    {
      for (const it0 of [plan, sect, img]) {
        const it = find(it0);
        const frame = [it.x, it.y, it.w, it.h].join();
        dbl(cen(it));
        ok(winRotSet(30 * D), 'the angle is set inside the window');
        ok(Math.abs(it.rot - 30 * D) < 1e-5, 'it.rot = 30°');
        near(viewAng(), 30 * D, 'viewAng() inside the window = the window angle', 1e-5);
        ok([it.x, it.y, it.w, it.h].join() === frame, 'the frame does not turn');
        near(winRotGet(), 30 * D, 'winRotGet', 1e-5);
        exitMS();
        near(viewAng(), 0, 'no angle after leaving');
        ok(Math.abs(it.rot - 30 * D) < 1e-5, 'the angle is kept');
      }
      // the plan: a model point goes where the turn about the window centre puts it
      const pl = find(plan);
      const c = cen(pl),
        m = P(pl.src.cx + 1000, pl.src.cy),
        N = vpN(pl);
      const pp = m2p(pl, m);
      near(pp.x, c.x + (1000 / N) * Math.cos(30 * D), 'a turned plan: x', 1e-3);
      near(pp.y, c.y + (1000 / N) * Math.sin(30 * D), 'a turned plan: y', 1e-3);
      const back = p2m(pl, pp);
      near(back.x, m.x, 'p2m inverts m2p (turned)', 1e-3);
      const mv = vpModelView(pl, { x: 100, y: 120, k: 3 });
      const pw = paperFromModelView(pl, mv);
      near(pw.x, 100, 'paperFromModelView inverts vpModelView x', 1e-6);
      near(pw.y, 120, 'paperFromModelView inverts vpModelView y', 1e-6);
      // drawn: the canvas is turned by −30° about the centre of the window
      const calls = [];
      const rec = new Proxy(function () {}, {
        get(t, k) {
          if (k === '__cadRecorder') return undefined;
          if (k === 'measureText') return () => ({ width: 10 });
          if (k === 'canvas') return { width: 100, height: 100 };
          if (k in t) return t[k];
          return (...a) => {
            if (k === 'rotate') calls.push([k, ...a]);
            return rec;
          };
        },
        set() {
          return true;
        }
      });
      const old = swapCtx(rec);
      try {
        drawSheet(shCur(), { direct: true });
      } finally {
        swapCtx(old);
      }
      ok(
        calls.some(c => c[0] === 'rotate' && Math.abs(Math.abs(c[1]) - 30 * D) < 1e-5),
        'the content is drawn in the turned canvas'
      );
      // the angle is gone: the usual drawing
      for (const it0 of [plan, sect, img]) {
        const it = find(it0);
        pushUndo();
        winRotApply(it, 0);
        ok(it.rot === undefined, 'angle 0 is not stored');
      }
    }

    // 6. the frame handles do not move the content on the paper (a plan, a section, a drawing)
    {
      const wp = [box.x0, box.y0, 0];
      const MP = P(find(plan).src.cx + 700, find(plan).src.cy - 400);
      const marks = () => ({
        plan: m2p(find(plan), MP),
        sect: (() => {
          const s_ = find(sect);
          return camToPaper(s_, camFor(s_, camGeo(s_)), wp);
        })(),
        img: (() => {
          const i_ = find(img),
            c = imgOf(i_),
            w = imgWin(i_, c),
            cc = cen(i_);
          return { x: cc.x + (500 - w.cx) * w.z, y: cc.y - (200 - w.cy) * w.z };
        })()
      });
      for (const [name, it0, hk] of [
        ['план', plan, 'w'],
        ['разрез', sect, 'e'],
        ['схема', img, 'n']
      ]) {
        const it = find(it0);
        const m0 = marks()[name === 'план' ? 'plan' : name === 'разрез' ? 'sect' : 'img'];
        const N0 = winInfo(it).N;
        SHT.sel = it.id;
        const hs = { w: [it.x, it.y + it.h / 2], e: [it.x + it.w, it.y + it.h / 2], n: [it.x + it.w / 2, it.y + it.h] }[
          hk
        ];
        const sp = scr(P(hs[0], hs[1]));
        ok(uiHooks.sheetDown(sp.x, sp.y, {}), `${name}: the handle is taken`);
        const to = scr(P(hs[0] + (hk === 'w' ? 15 : hk === 'e' ? -10 : 0), hs[1] + (hk === 'n' ? -12 : 0)));
        uiHooks.sheetMove(to.x, to.y);
        uiHooks.sheetUp();
        const m1 = marks()[name === 'план' ? 'plan' : name === 'разрез' ? 'sect' : 'img'];
        near(m1.x, m0.x, `${name}: the content point stays on the paper (x)`, 0.05);
        near(m1.y, m0.y, `${name}: the content point stays on the paper (y)`, 0.05);
        near(winInfo(it).N, N0, `${name}: the scale is kept`, 1e-3);
      }
    }

    // 7. a window of a complex shape: the content is clipped by the contour
    {
      const it = find(plan);
      const tri = [P(it.x + 10, it.y + 10), P(it.x + it.w - 10, it.y + 20), P(it.x + it.w / 2, it.y + it.h - 8)];
      const cmd = mkVpClipFor(it);
      cmd.onPoint(tri[0]);
      cmd.onPoint(tri[1]);
      cmd.onPoint(tri[2]);
      ok(cmd.onEnter() === 'end', 'the contour is closed by Enter');
      ok(it.poly && it.poly.length === 3, 'the contour is stored in the view');
      const bb = polyBox(it.poly);
      ok(
        Math.abs(it.x - bb[0]) < 0.01 && Math.abs(it.w - (bb[2] - bb[0])) < 0.01,
        'the frame is the box of the contour'
      );
      ok(
        vpHas(it, P((tri[0].x + tri[1].x + tri[2].x) / 3, (tri[0].y + tri[1].y + tri[2].y) / 3)),
        'inside the contour'
      );
      ok(!vpHas(it, P(it.x + 1, it.y + it.h - 1)), 'a corner of the box outside the contour is outside the window');
      // the drawing is cut: every paint of the view is made under the clip of the contour, and the content reaches beyond it
      const ops = [],
        clips = [];
      let path = [],
        stack = [[]];
      const paint = op => ops.push({ op, depth: stack.length, clip: stack[stack.length - 1], pts: path.slice() });
      const rec = new Proxy(function () {}, {
        get(t, k) {
          if (k === '__cadRecorder') return undefined;
          if (k === 'measureText') return () => ({ width: 10 });
          if (k === 'canvas') return { width: 100, height: 100 };
          if (k === 'save') return () => stack.push(stack[stack.length - 1].slice());
          if (k === 'restore') return () => stack.length > 1 && stack.pop();
          if (k === 'beginPath') return () => (path = []);
          if (k === 'moveTo' || k === 'lineTo') return (x, y) => path.push([x, y]);
          if (k === 'rect')
            return (x, y, w, h) =>
              (path = [
                [x, y],
                [x + w, y],
                [x + w, y + h],
                [x, y + h]
              ]);
          if (k === 'clip')
            return () => {
              clips.push(path.slice());
              stack[stack.length - 1] = [...stack[stack.length - 1], path.slice()];
            };
          if (k === 'stroke' || k === 'fill') return () => paint(k);
          if (k === 'drawImage')
            return (im, x, y, w, h) =>
              ops.push({
                op: 'drawImage',
                clip: stack[stack.length - 1],
                pts: [
                  [x, y],
                  [x + w, y + h]
                ]
              });
          if (k in t) return t[k];
          return () => rec;
        },
        set() {
          return true;
        }
      });
      const old = swapCtx(rec);
      try {
        drawSheet({ ...shCur(), items: [it] }, { direct: true });
      } finally {
        swapCtx(old);
      }
      const poly = it.poly.map(q => w2s(q));
      ok(
        clips.some(
          c =>
            c.length === 3 && c.every((p, i) => Math.abs(p[0] - poly[i].x) < 1e-6 && Math.abs(p[1] - poly[i].y) < 1e-6)
        ),
        'the contour is a clip of the view'
      );
      const own = ops.filter(o => o.clip.some(c => c.length === 3));
      ok(own.length > 20, 'the view is painted under the clip of the contour: ' + own.length);
      const inTri = p => {
        let c = false;
        for (let i = 0, j = 2; i < 3; j = i++) {
          const a = poly[i],
            b = poly[j];
          if (a.y > p[1] !== b.y > p[1] && p[0] < ((b.x - a.x) * (p[1] - a.y)) / (b.y - a.y) + a.x) c = !c;
        }
        return c;
      };
      const beyond = own.filter(o => o.pts.length && o.pts.every(p => !inTri(p)));
      ok(beyond.length > 0, 'the plan has elements outside the contour: they are cut by the clip, not by the data');
      // the same view without the contour has no such clip
      const it2 = JSON.parse(JSON.stringify(it));
      delete it2.poly;
      const clips2 = clips.length;
      const old2 = swapCtx(rec);
      try {
        drawSheet({ ...shCur(), items: [it2] }, { direct: true });
      } finally {
        swapCtx(old2);
      }
      ok(!clips.slice(clips2).some(c => c.length === 3), 'without the contour: no contour clip');
      // vertices are edited by handles; the content stays on the paper; the rectangle returns
      SHT.sel = it.id;
      const mp = P(it.src.cx, it.src.cy);
      const m0 = m2p(it, mp);
      const v = it.poly[2];
      const sp = scr(v);
      ok(uiHooks.sheetDown(sp.x, sp.y, {}), 'a vertex handle is taken');
      const to = scr(P(v.x + 6, v.y - 4));
      uiHooks.sheetMove(to.x, to.y);
      uiHooks.sheetUp();
      near(it.poly[2].x, Math.round(v.x + 6), 'the vertex moved');
      const m1 = m2p(it, mp);
      near(m1.x, m0.x, 'the contour edit keeps the content (x)', 0.05);
      near(m1.y, m0.y, 'the contour edit keeps the content (y)', 0.05);
      winRect(it);
      ok(!it.poly, 'the rectangle returns');
      // «Контур» from a closed polyline of the sheet: the polyline becomes the contour
      docView.vp = 'P' + shCur().id;
      const pl = addEnt({
        type: 'pline',
        closed: true,
        pts: [
          P(it.x + 5, it.y + 5),
          P(it.x + it.w - 5, it.y + 5),
          P(it.x + it.w - 5, it.y + it.h - 5),
          P(it.x + 5, it.y + it.h - 5)
        ],
        layer: S.cur
      });
      ok(pl.vp === 'P' + shCur().id, 'the polyline belongs to the sheet');
      const n1 = S.ents.length;
      const cmd2 = mkVpClipFor(it);
      ok(cmd2.onPoint(P(it.x + 5, it.y + it.h / 2)) === 'end', 'the closed polyline is taken at a click');
      ok(
        it.poly && it.poly.length === 4 && S.ents.length === n1 - 1,
        'the polyline became the contour and was removed'
      );
      winRect(it);
    }

    // 8. «Показать выделенное» inside the window: the selection fits the window
    {
      const it = find(plan);
      dbl(cen(it));
      const walls = S.ents.filter(e => e.type === 'wall').slice(0, 2);
      ok(walls.length === 2, 'two walls to show');
      const N0 = vpN(it);
      ok(zoomToEnts(walls), 'zoomToEnts is taken');
      ok(vpN(it) !== N0, 'the scale changed to fit the selection');
      const pts = walls.flatMap(e => samplePts(e));
      const q = pts.map(p => m2p(it, p));
      const x0 = Math.min(...q.map(p => p.x)),
        x1 = Math.max(...q.map(p => p.x)),
        y0 = Math.min(...q.map(p => p.y)),
        y1 = Math.max(...q.map(p => p.y));
      ok(
        x0 >= it.x - 0.5 && x1 <= it.x + it.w + 0.5 && y0 >= it.y - 0.5 && y1 <= it.y + it.h + 0.5,
        'the selection is inside the window'
      );
      ok(uiHooks.vpActive(), 'the window is active for the buttons');
      exitMS();
      ok(!uiHooks.vpActive(), 'not active after leaving');
    }

    // 9. a 3D view is orbited by the left button inside its window; one undo step
    {
      const it = find(c3);
      const f0 = JSON.stringify(camFor(it, camGeo(it)).f.map(v => +v.toFixed(3)));
      const n0 = documentState.undoS.length;
      dbl(cen(it));
      const s0 = scr(cen(it));
      ok(uiHooks.sheetDown(s0.x, s0.y, {}), 'the left button inside a 3D window is taken');
      uiHooks.sheetMove(s0.x + 50, s0.y + 20);
      uiHooks.sheetUp();
      exitMS();
      const f1 = JSON.stringify(camFor(it, camGeo(it)).f.map(v => +v.toFixed(3)));
      ok(f0 !== f1, 'the camera direction changed');
      ok(documentState.undoS.length === n0 + 1, 'one undo step for the orbit');
      undo();
      ok(
        JSON.stringify(camFor(find(c3), camGeo(find(c3))).f.map(v => +v.toFixed(3))) === f0,
        'undo returns the direction'
      );
    }

    // 10. the file: the data of the views survive a save / open; the print draws the new place of the content
    {
      const keep = state(find(plan)) + state(find(sect)) + state(find(c3)) + state(find(img));
      const js = snapshot();
      restore(js);
      const sh2 = shCur();
      const it2 = id => sh2.items.find(i => i.id === id);
      ok(
        state(it2(plan.id)) + state(it2(sect.id)) + state(it2(c3.id)) + state(it2(img.id)) === keep,
        'the views survive a save and an open'
      );
      const cv = sheetCanvas(sh2, 2);
      ok(cv && cv.width > 0, 'the sheet is printed');
    }

    // 11. an old file: the views without the new fields behave as before
    {
      const o = JSON.parse(snapshot());
      for (const s of o.x.proj.sheets)
        for (const it of s.items) {
          delete it.rot;
          delete it.vlock;
          delete it.poly;
          delete it.vw;
        }
      restore(JSON.stringify(o));
      const sh3 = shCur();
      const p3 = sh3.items.find(i => i.id === plan.id),
        i3 = sh3.items.find(i => i.id === img.id);
      const N = vpN(p3),
        c = cen(p3);
      // the former mapping
      const m = P(p3.src.cx + 1500, p3.src.cy - 900),
        pp = m2p(p3, m);
      near(pp.x, c.x + 1500 / N, 'old plan: model → paper x');
      near(pp.y, c.y - 900 / N, 'old plan: model → paper y');
      const mv = vpModelView(p3, { x: 200, y: 140, k: 4 });
      near(mv.x, p3.src.cx + (200 - c.x) * N, 'old plan: the model view x');
      near(mv.y, p3.src.cy + (140 - c.y) * N, 'old plan: the model view y');
      near(mv.k, 4 / N, 'old plan: the model view k');
      const im = imgOf(i3);
      const w = imgWin(i3, im);
      near(w.z, Math.min(i3.w / im.w, i3.h / im.h), 'old drawing: fitted as before');
      near(w.cx, im.w / 2, 'old drawing: centred');
      drawSheet(sh3, { direct: true });
      drawSheet(sh3, {});
      ok(sheetCanvas(sh3, 1).width > 0, 'an old sheet is printed');
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL ' + e.message + '\n' + (e.stack || ''));
  }
}, 50);
