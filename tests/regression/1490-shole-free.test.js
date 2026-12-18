// «Отверстие в плите» of a free shape (the outline drawn by the user): the command draws it with the PLINE command (segments and arcs, «Замкнуть»,
// Enter, a click at the first point), the element { shape: 'free', pts, b }; the outline with flattened arcs, the exact area, the slab area =
// outline − openings (with an arc too), the slab is cut in 3D by a closed solid, the plan / panel / specification / floor cut, the checks
// (self-crossing, beyond the slab, overlapping), the switch of the shape in the panel, move / rotate / mirror, the links between the levels;
// round and rectangular openings of older projects are unchanged.
// @timeout 300
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t = 1e-6) => Math.abs(a - b) <= t;
    window.__legacySample = false;
    sceneState.raw = true;
    S.ents.length = 0;
    S.ceil = 2700;
    S.x.lv = null;
    S.x.rl = [];
    documentState.docVer++;
    const TOP = lvCur().top,
      TH = lvCur().slab || 200;
    const slab = addEnt({
      type: 'slab',
      pts: [P(0, 0), P(8000, 0), P(8000, 6000), P(0, 6000)],
      th: TH,
      z: TOP,
      layer: ensureLayer('Перекрытия')
    });
    const holes = () => S.ents.filter(e => e.type === 'shole');
    const issuesOf = e => {
      documentState.docVer++;
      return validate()
        .filter(i => i.id === e.id)
        .map(i => i.lvl + ':' + i.msg);
    };

    /* ---- 1. the command: a round opening as before, then the free outline ---- */
    startCmd('shole');
    finishIf(commandsState.cmd.onInput('кр'));
    ok(commandsState.cmd.noDyn === true && !commandsState.cmd.base(), 'round: no dynamic input, no base point');
    deliverPoint(P(7000, 5000));
    const rnd = holes()[0];
    ok(
      rnd && rnd.shape === 'round' && rnd.d === 110 && rnd.w === 300 && rnd.h === 300 && rnd.sleeve === true,
      'the round opening of the command is as before: ' + JSON.stringify(rnd)
    );
    ok(commandsState.cmd && commandsState.cmd.name === 'shole', 'the command goes on');
    ok(
      commandsState.cmd
        .bar()
        .map(b => b.n + (b.on ? '*' : ''))
        .join('|') === 'Круглое*|Прямоугольное|Свободный контур',
      'bar of the shapes: ' + commandsState.cmd.bar().map(b => b.n + (b.on ? '*' : ''))
    );
    finishIf(commandsState.cmd.onInput('св'));
    ok(commandsState.cmd.bar()[2].on && commandsState.cmd.noDyn === false, 'free outline: dynamic input is on');
    ok(/свободный контур: первая точка/.test(commandsState.cmd.prompt()), 'prompt: ' + commandsState.cmd.prompt());
    // a rectangle 2000 × 1000 by four clicks, Enter closes it
    for (const p of [P(1000, 1000), P(3000, 1000), P(3000, 2000), P(1000, 2000)]) deliverPoint(p);
    ok(!commandsState.cmd.bar(), 'no bar of the shapes while the outline is drawn');
    ok(/Дуга/.test(commandsState.cmd.prompt()) && /Замкнуть/.test(commandsState.cmd.prompt()), 'prompt of the outline');
    ok(
      commandsState.cmd.base() && commandsState.cmd.base().x === 1000,
      'the base point is the last point (length input)'
    );
    finishIf(commandsState.cmd.onEnter());
    const fr = holes()[1];
    ok(fr && fr.shape === 'free' && fr.pts.length === 4 && !fr.b && !fr.p, 'free opening: ' + JSON.stringify(fr));
    ok(fr.sleeve === false && fr.layer === 'Отверстия и проходки', 'no sleeve, the layer of openings');
    ok(commandsState.cmd && commandsState.cmd.name === 'shole', 'the command goes on with the next outline');
    // the second outline: a segment, then an arc (tangent), «Отменить» takes the last point back, a click at the first point closes
    deliverPoint(P(5000, 1000));
    deliverPoint(P(6500, 1000));
    finishIf(commandsState.cmd.onInput('д'));
    deliverPoint(P(6500, 2500));
    finishIf(commandsState.cmd.onInput('от'));
    deliverPoint(P(5500, 2600));
    finishIf(commandsState.cmd.onInput('о'));
    deliverPoint(P(5000, 2500));
    view.k = 0.1;
    deliverPoint(P(5010, 1010));
    const fa = holes()[2];
    ok(fa && fa.shape === 'free' && fa.pts.length === 4, 'outline with an arc: ' + JSON.stringify(fa));
    ok(fa.b && near(fa.b[1], 1, 1e-9) && !fa.b[0] && !fa.b[2] && !fa.b[3], 'the tangent arc is a half circle: ' + fa.b);
    // two points and Enter: no opening, the command ends
    deliverPoint(P(100, 100));
    deliverPoint(P(200, 100));
    finishIf(commandsState.cmd.onEnter());
    ok(!commandsState.cmd && holes().length === 3, 'an outline of two points makes nothing');
    ok(mkSHole.shape === 'free', 'the shape is remembered');
    startCmd('shole');
    ok(commandsState.cmd.bar()[2].on, 'the next run starts with the free outline');
    endCmd();
    mkSHole.shape = 'round';

    /* ---- 2. geometry: the outline, the area, the slab ---- */
    ok(near(sholeArea(fr), 2e6) && sholePoly(fr).length === 4, 'rectangle 2000 × 1000: ' + sholeArea(fr));
    const half = (Math.PI * 750 * 750) / 2;
    ok(near(sholeArea(fa), 1500 * 1500 + half, 1e-3), 'the arc adds a half circle R750: ' + sholeArea(fa));
    const flat = Math.abs(polyArea(sholePoly(fa)));
    ok(sholePoly(fa).length > 20 && Math.abs(flat - sholeArea(fa)) / sholeArea(fa) < 2e-3, 'flattened arc: ' + flat);
    ok(
      sholePoly(fa).every(p => p.x <= 6500 + 750 + 1e-6) && sholePoly(fa).some(p => p.x > 6500 + 740),
      'the arc bulges outside the chord'
    );
    ok(inPoly(sholeCen(fr), sholePoly(fr)) && inPoly(sholeCen(fa), sholePoly(fa)), 'the inner point is inside');
    ok(
      sholeTag(fr) === 'свободной формы 2.00 м²' && XT.shole.group(fr) === 'Отверстие в плите свободной формы 2.00 м²',
      sholeTag(fr)
    );
    const gross = 8000 * 6000;
    let A = slabArea(slab);
    const rA = (Math.PI * 110 * 110) / 4;
    ok(A.n === 3 && near(A.gross, gross), 'three openings cut the slab: ' + JSON.stringify(A));
    ok(
      near(A.net, gross - 2e6 - (1500 * 1500 + half) - rA, 1e-3),
      'slab area = outline − openings (with the arc): ' + A.net
    );
    // specification and panel of the slab
    const rows = {};
    const put = (sec, key, def, f) => {
      const r = rows[sec + '|' + key] || (rows[sec + '|' + key] = { ...def, q: 0, ids: [] });
      f(r);
    };
    XT.slab.spec(slab, put);
    ok(
      near(rows['Конструкции|s' + TH].q, A.net / 1e6, 1e-9),
      'specification of the slab: ' + rows['Конструкции|s' + TH].q
    );
    ok(
      XT.slab.panel(slab).includes((A.net / 1e6).toFixed(2) + ' м²') &&
        XT.slab.panel(slab).includes('отверстия') &&
        XT.slab.panel(slab).includes('Объём') &&
        XT.slab.panel(slab).includes(((A.net / 1e6) * (TH / 1000)).toFixed(2) + ' м³'),
      'panel of the slab: ' + XT.slab.panel(slab)
    );
    // an inward arc takes the half circle off
    fa.b[1] = -1;
    ok(near(sholeArea(fa), 1500 * 1500 - half, 1e-3), 'inward arc: ' + sholeArea(fa));
    fa.b[1] = 1;

    /* ---- 3. 3D: the slab is cut, the solid is closed ---- */
    const hs = slabHoles(slab);
    ok(
      hs.length === 3 && hs.some(h => h.length > 20) && hs.some(h => h.length === 4),
      'holes of the slab: ' + hs.map(h => h.length)
    );
    const key0 = JSON.stringify(XT.slab.k3(slab));
    // volume of a triangle soup by the divergence theorem: equal to area × thickness only for a closed, consistently turned solid
    const volume = ms => {
      let v = 0;
      for (const m of ms)
        for (let i = 0; i + 8 < m.pos.length; i += 9) {
          const [ax, ay, az, bx, by, bz, cx, cy, cz] = m.pos.slice(i, i + 9);
          v += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
        }
      return Math.abs(v);
    };
    const flatA = gross - hs.reduce((t, h) => t + Math.abs(polyArea(h)), 0);
    const ms = slabCsgMeshes(slab, slabOutline(slab), hs, [], '#b9b4ab');
    const vol = volume(ms);
    ok(
      Math.abs(vol - flatA * TH) / (flatA * TH) < 1e-6,
      'closed solid: volume ' + vol + ' = area × thickness ' + flatA * TH
    );
    ok(Math.abs(vol - A.net * TH) / (A.net * TH) < 1e-3, 'the solid has the area of the slab without the openings');
    // every edge of the cut solid is shared by two triangles in opposite directions
    {
      const E = new Map(),
        r = v => Math.round(v * 100) / 100;
      for (const m of ms)
        for (let i = 0; i + 8 < m.pos.length; i += 9) {
          const v = [0, 3, 6].map(k => r(m.pos[i + k]) + ',' + r(m.pos[i + k + 1]) + ',' + r(m.pos[i + k + 2]));
          for (let k = 0; k < 3; k++) {
            const a = v[k],
              b = v[(k + 1) % 3];
            if (a === b) continue;
            E.set(a + '|' + b, (E.get(a + '|' + b) || 0) + 1);
          }
        }
      // signed sum of every undirected edge along a line is zero for a closed surface (T-joints of the CSG included):
      // the boundary of the surface as a chain — the sum of the directed edges at every vertex — vanishes
      const V = new Map();
      for (const [k, n] of E) {
        const [a, b] = k.split('|');
        V.set(a, (V.get(a) || 0) + n);
        V.set(b, (V.get(b) || 0) - n);
      }
      ok(
        [...V.values()].every(x => x === 0),
        'the boundary of the solid is empty (closed surface)'
      );
    }
    const g3 = build3(fa);
    ok(
      g3 && g3.raw && g3.raw.length && g3.raw.every(m => Array.from(m.pos).every(Number.isFinite)),
      '3D mark of the free opening'
    );

    /* ---- 4. editing by the grips ---- */
    const grips = e => gripsOf(e);
    let G = grips(fr);
    ok(
      G.length === 9 && G.filter(g => g.edge).length === 4,
      'grips: 4 vertices, 4 edges, the inner point: ' + G.length
    );
    ok(
      G.slice(0, 4).every((g, i) => gripVertex({ e: fr, g }) && gripVertex({ e: fr, g }).i === i),
      'vertex grips'
    );
    ok(
      G.slice(4, 8).every((g, i) => !gripVertex({ e: fr, g }) && gripEdge({ e: fr, g }).i === i),
      'edge grips'
    );
    ok(!gripVertex({ e: fr, g: G[8] }) && !gripEdge({ e: fr, g: G[8] }), 'the inner point is no vertex and no edge');
    // a vertex
    let n = G[2].apply(fr, P(3500, 2500));
    ok(
      n.pts[2].x === 3500 && n.pts[2].y === 2500 && n.pts[1].x === 3000 && fr.pts[2].x === 3000,
      'a vertex grip moves one point of a copy'
    );
    // an edge: both ends, along the normal
    n = G[5].apply(fr, P(3400, 1500));
    ok(
      n.pts[1].x === 3400 && n.pts[2].x === 3400 && n.pts[1].y === 1000 && n.pts[0].x === 1000,
      'an edge grip moves the side: ' + JSON.stringify(n.pts)
    );
    ok(G[7].p.x === 1000 && G[7].p.y === 1500, 'the closing edge has its grip');
    // the inner point moves the whole outline
    n = G[8].apply(fr, add(G[8].p, P(250, -100)));
    ok(
      n.pts.every((p, i) => near(p.x, fr.pts[i].x + 250) && near(p.y, fr.pts[i].y - 100)),
      'the inner point moves the outline'
    );
    // the edge grip of an arc stands at the middle of the arc
    G = grips(fa);
    ok(
      near(G[5].p.x, 6500 + 750) && near(G[5].p.y, 1750),
      'arc grip at the middle of the arc: ' + JSON.stringify(G[5].p)
    );
    ok(
      XT.shole.arcEdges(fa) && XT.shole.arcEdges(fr) && !XT.shole.arcEdges(rnd) && hasArcEdges(fa) && !hasArcEdges(rnd),
      'arcEdges: free outlines only'
    );
    // add a vertex in the middle of a straight edge, then remove it
    const a0 = sholeArea(fr);
    ok(addVertex(fr, 0) && fr.pts.length === 5 && fr.pts[1].x === 2000 && fr.pts[1].y === 1000, 'vertex added');
    ok(near(sholeArea(fr), a0), 'a vertex on the edge does not change the area');
    fr.pts[1] = P(2000, 600);
    ok(near(sholeArea(fr), a0 + 2000 * 400 * 0.5), 'the new vertex pulled out: ' + sholeArea(fr));
    ok(removeVertex(fr, 1) && fr.pts.length === 4 && near(sholeArea(fr), a0), 'vertex removed');
    ok(canRemoveVertex(fr), 'four points: a vertex may be removed');
    removeVertex(fr, 3);
    ok(
      fr.pts.length === 3 && !canRemoveVertex(fr) && removeVertex(fr, 0) === false && fr.pts.length === 3,
      'not below three points'
    );
    fr.pts.push(P(1000, 2000));
    // a vertex on an arc: two arcs of the same circle, the area is the same
    const aa = sholeArea(fa);
    ok(addVertex(fa, 1) && fa.pts.length === 5 && fa.b.length === 5, 'vertex on the arc: ' + JSON.stringify(fa.b));
    ok(near(fa.pts[2].x, 7250) && near(fa.pts[2].y, 1750), 'the vertex is on the arc: ' + JSON.stringify(fa.pts[2]));
    ok(
      near(fa.b[1], Math.tan(Math.PI / 8)) && near(fa.b[2], Math.tan(Math.PI / 8)) && !fa.b[0] && !fa.b[3],
      'two quarter arcs'
    );
    ok(near(sholeArea(fa), aa, 1e-3), 'the area stays: ' + sholeArea(fa));
    // removing it leaves a straight segment between the neighbours
    ok(
      removeVertex(fa, 2) && fa.pts.length === 4 && fa.b.length === 4 && fa.b[1] === 0,
      'vertex removed, straight: ' + fa.b
    );
    ok(near(sholeArea(fa), 1500 * 1500), 'a square again');
    // «Дуга»: the edge is bent through a point, «Выпрямить» makes it straight
    ok(!edgeIsArc(fa, 1), 'straight edge');
    const ag = arcEdgeGrip(fa, 1);
    ok(
      ag && ag.edge && ag.seg === 1 && /ДУГА/.test(ag.prompt) && near(ag.p.x, 6500) && near(ag.p.y, 1750),
      'arc grip of a straight edge'
    );
    n = ag.apply(fa, P(7250, 1750));
    ok(near(n.b[1], 1) && n.pts.length === 4 && !fa.b[1], 'bent to a half circle: ' + n.b);
    ok(near(ag.apply(fa, P(5750, 1750)).b[1], -1), 'bent inside');
    ok(ag.apply(fa, P(6501, 1750)).b[1] === 0, 'a point on the chord: straight');
    ok(
      near(bulgeThrough(P(0, 0), P(2, 0), P(1, -1)), 1) && near(bulgeThrough(P(0, 0), P(2, 0), P(1, 1)), -1),
      'bulgeThrough'
    );
    const cmd = mkGrip(fa, ag);
    ok(/ДУГА/.test(cmd.prompt()), 'the grip command asks for a point on the arc');
    cmd.onPoint(P(7250, 1750));
    ok(near(fa.b[1], 1) && edgeIsArc(fa, 1) && near(sholeArea(fa), aa, 1e-3), 'the edge is an arc again');
    ok(straightenEdge(fa, 1) && fa.b[1] === 0 && !edgeIsArc(fa, 1) && straightenEdge(fa, 1) === false, 'straightened');
    mkGrip(fa, arcEdgeGrip(fa, 1)).onPoint(P(7250, 1750));
    ok(near(fa.b[1], 1), 'and bent back');
    ok(JSON.stringify(XT.slab.k3(slab)) === key0, 'the 3D key of the slab is back with the outline');
    fa.pts[0] = P(4800, 900);
    ok(JSON.stringify(XT.slab.k3(slab)) !== key0, 'the 3D key of the slab follows a vertex of the opening');
    fa.pts[0] = P(5000, 1000);

    /* ---- 5. plan, snaps, panel, specification, the floor cut ---- */
    S.sel = new Set();
    for (const e of holes()) drawEnt(e);
    drawEnt(fa, 'ghost');
    const keys = XT.shole.keys(fa);
    ok(
      keys.filter(k => k.k === 'end').length === 4 &&
        keys.filter(k => k.k === 'mid').length === 3 &&
        keys.filter(k => k.k === 'ins').length === 1,
      'snap points: ' + keys.map(k => k.k)
    );
    ok(
      XT.shole.inside(fa, P(7000, 1750)) && !XT.shole.inside(fa, P(7300, 1100)) && XT.shole.dist(fa, P(6000, 1500)) < 0,
      'picking inside the arc'
    );
    ok(
      slabHoleAt(P(7000, 1750)) === fa && slabHoleAt(P(2000, 1500)) === fr && !slabHoleAt(P(4000, 4000)),
      'slabHoleAt'
    );
    const cut = XT.shole.cut(fa, 'floor');
    ok(cut && cut.length > 20 && XT.shole.cut(fa, 'ceil') === null, 'the floor finish is cut by the outline');
    let html = XT.shole.panel(fa);
    ok(
      html.includes('Свободный контур') &&
        html.includes('4 вершин') &&
        html.includes('дуг: 1') &&
        html.includes('Площадь') &&
        html.includes('Периметр'),
      'panel of the free opening'
    );
    ok(
      !html.includes('data-x="sleeve"') && !html.includes('data-x="w"') && html.includes('data-x="fire"'),
      'no sleeve and no sizes for a free outline'
    );
    html = XT.shole.panel(rnd);
    ok(
      html.includes('data-x="d"') && html.includes('data-x="sleeve"') && html.includes('Свободный контур'),
      'panel of the round opening keeps its fields'
    );
    for (const k of Object.keys(rows)) delete rows[k];
    fa.fire = true;
    for (const e of holes()) XT.shole.spec(e, put);
    const names = Object.values(rows).map(r => r.name + ' = ' + Math.round(r.q * 1000) / 1000 + ' ' + r.u);
    ok(
      names.includes(`Отверстие алмазным бурением Ø110 в плите ${TH} мм = 1 шт`),
      'round row as before: ' + names.join(' | ')
    );
    ok(names.includes(`Гильза Ø110 L=${TH + 40} = 1 шт`), 'sleeve row as before');
    ok(names.includes(`Проём свободной формы 2.00 м² в плите ${TH} мм = 1 шт`), 'free row: ' + names.join(' | '));
    ok(
      names.some(s => /^Проём свободной формы 3\.13 м² в плите/.test(s)),
      'free row with the arc: ' + names.join(' | ')
    );
    const perim = 1500 * 3 + Math.PI * 750;
    ok(
      names.includes(`Огнезащитная заделка проёма свободной формы по контуру = ${Math.round(perim) / 1000} м`),
      'fire sealing by the length of the edge: ' + names.join(' | ')
    );
    fa.fire = false;

    /* ---- 6. the checks ---- */
    ok(!issuesOf(fr).length && !issuesOf(fa).length, 'good openings: no issues ' + issuesOf(fr) + issuesOf(fa));
    // a bow-tie: the outline crosses itself — a warning, the slab is not cut, the area is not taken off
    const bow = addEnt({
      type: 'shole',
      shape: 'free',
      pts: [P(1000, 4000), P(2000, 5000), P(2000, 4000), P(1000, 5000)],
      layer: 'Отверстия и проходки'
    });
    ok(sholeBad(bow) && !sholeBad(fr) && !sholeBad(fa), 'self-crossing found');
    ok(
      issuesOf(bow).some(s => /^warn:.*пересекает сам себя/.test(s)),
      'warning: ' + issuesOf(bow)
    );
    ok(slabHoles(slab).length === 3 && slabArea(slab).n === 3, 'a self-crossing outline cuts nothing');
    drawEnt(bow);
    ok(XT.shole.panel(bow).includes('пересекает сам себя'), 'the panel says so');
    bow.pts = [P(1000, 4000), P(2000, 4000), P(2000, 5000), P(1000, 5000)];
    ok(!sholeBad(bow) && !issuesOf(bow).length && slabHoles(slab).length === 4, 'fixed: cuts the slab');
    // beyond the edge of the slab
    bow.pts[1] = P(2000, -500);
    documentState.docVer++;
    ok(
      issuesOf(bow).some(s => /^warn:.*выходит за контур плиты/.test(s)),
      'warning: ' + issuesOf(bow)
    );
    ok(slabHoles(slab).length === 3 && slabArea(slab).n === 3, 'an opening beyond the edge does not cut the slab');
    bow.pts = [P(9000, 4000), P(9500, 4000), P(9500, 5000), P(9000, 5000)];
    ok(
      issuesOf(bow).some(s => /^warn:.*вне плит этажа/.test(s)),
      'outside every slab: ' + issuesOf(bow)
    );
    // overlapping another opening
    bow.pts = [P(2500, 1500), P(3500, 1500), P(3500, 2500), P(2500, 2500)];
    ok(
      issuesOf(bow).some(s => /^warn:.*пересекается с другим отверстием/.test(s)),
      'overlap: ' + issuesOf(bow)
    );
    ok(!issuesOf(fr).some(s => /пересекается/.test(s)), 'the pair is reported once');
    S.ents.splice(S.ents.indexOf(bow), 1);
    // no slab on the level: an opening is only a mark, no warning
    const keep = S.ents.splice(S.ents.indexOf(slab), 1)[0];
    ok(!issuesOf(fr).length, 'no slabs: no warning');
    S.ents.unshift(keep);
    documentState.docVer++;

    /* ---- 7. the shape in the panel: round / rectangle → free outline → rectangle ---- */
    const r1 = addEnt({
      type: 'shole',
      shape: 'rect',
      d: 110,
      w: 600,
      h: 400,
      rot: Math.PI / 6,
      p: P(4000, 4500),
      sleeve: true,
      fire: false,
      layer: 'Отверстия и проходки'
    });
    const rp = sholePoly(r1).map(p => [p.x, p.y]);
    writeFormField(r1, 'shape', 'free');
    ok(
      r1.shape === 'free' && r1.pts.length === 4 && !r1.p && r1.sleeve === false,
      'rectangle → free: ' + JSON.stringify(r1)
    );
    ok(
      r1.pts.every((p, i) => near(p.x, rp[i][0]) && near(p.y, rp[i][1])) && near(sholeArea(r1), 600 * 400, 1e-6),
      'the same corners (turned)'
    );
    writeFormField(r1, 'shape', 'rect');
    ok(
      r1.shape === 'rect' && !r1.pts && !r1.b && r1.p && near(r1.p.x, 4000, 1) && near(r1.p.y, 4500, 1) && r1.rot === 0,
      'free → rectangle by the bounding box: ' + JSON.stringify(r1)
    );
    const r2 = addEnt({
      type: 'shole',
      shape: 'round',
      d: 400,
      w: 300,
      h: 300,
      rot: 0,
      p: P(6000, 4500),
      sleeve: true,
      fire: false,
      layer: 'Отверстия и проходки'
    });
    writeFormField(r2, 'shape', 'free');
    ok(r2.pts.length === 4 && r2.b.every(x => near(x, Math.tan(Math.PI / 8))), 'circle → four quarter arcs');
    ok(
      near(sholeArea(r2), (Math.PI * 400 * 400) / 4, 1e-3) &&
        near(sholeCen(r2).x, 6000, 1e-6) &&
        near(sholeCen(r2).y, 4500, 1e-6),
      'the same circle: ' + sholeArea(r2)
    );
    ok(
      sholePoly(r2).every(p => near(Math.hypot(p.x - 6000, p.y - 4500), 200, 1e-6)),
      'all points on the circle'
    );
    writeFormField(r2, 'shape', 'round');
    ok(r2.shape === 'round' && r2.d === 400 && near(r2.p.x, 6000) && !r2.pts, 'free → round: ' + JSON.stringify(r2));
    writeFormField(r2, 'd', 250);
    ok(r2.d === 250 && r2.shape === 'round', 'other fields are written as before');

    /* ---- 8. move, rotate, mirror ---- */
    let m = mapEnt(fa, p => add(p, P(100, 200)));
    ok(
      m.pts.every((p, i) => near(p.x, fa.pts[i].x + 100) && near(p.y, fa.pts[i].y + 200)) &&
        near(sholeArea(m), sholeArea(fa), 1e-6) &&
        !m.p,
      'move'
    );
    m = mapEnt(fa, p => P(-p.y, p.x), Math.PI / 2);
    ok(near(sholeArea(m), sholeArea(fa), 1e-3) && near(m.b[1], 1), 'rotate keeps the arc');
    const mir = mapEnt(fa, p => P(-p.x, p.y));
    XT.shole.mirror(mir, fa);
    ok(
      near(mir.b[1], -1) && near(sholeArea(mir), sholeArea(fa), 1e-3),
      'mirror: the bulge changes its sign, the area stays: ' + sholeArea(mir)
    );
    m = mapEnt(rnd, p => add(p, P(10, 0)), 0.5);
    ok(m.p.x === rnd.p.x + 10 && m.rot === 0.5 && !m.pts, 'a round opening is mapped as before');

    /* ---- 9. links between the levels and the cable riser use the outline ---- */
    ok(
      sholeFits(fr, P(2000, 1500), { d: 100 }) &&
        !sholeFits(fr, P(1020, 1500), { d: 100 }) &&
        !sholeFits(fr, P(500, 1500), { d: 100 }),
      'sholeFits: free'
    );
    ok(
      sholeFits(rnd, rnd.p, { d: 100 }) && !sholeFits(rnd, add(rnd.p, P(40, 0)), { d: 100 }),
      'sholeFits: round as before'
    );
    ok(
      sholeFits(r1, r1.p, { w: 200, h: 100 }) && !sholeFits(r1, add(r1.p, P(r1.w / 2 - 80, 0)), { w: 200, h: 100 }),
      'sholeFits: rectangle as before'
    );
    ok(
      sholeNear(fr, P(2000, 1500), 30) && sholeNear(fr, P(980, 1500), 30) && !sholeNear(fr, P(900, 1500), 30),
      'sholeNear: free'
    );
    ok(
      sholeNear(rnd, add(rnd.p, P(50, 0)), 30) && !sholeNear(rnd, add(rnd.p, P(60, 0)), 30),
      'sholeNear: round as before (half of Ø110)'
    );

    /* ---- 10. an older project: round and rectangular openings read and drawn as before ---- */
    const old = {
      type: 'shole',
      shape: 'rect',
      d: 200,
      w: 260,
      h: 160,
      rot: 0,
      p: P(500, 500),
      sleeve: true,
      fire: true
    };
    const snap = JSON.stringify(old);
    const q = sholePoly(old);
    ok(
      JSON.stringify(q.map(p => [p.x, p.y])) === '[[370,420],[630,420],[630,580],[370,580]]',
      'rectangle outline: ' + JSON.stringify(q)
    );
    ok(sholePoly({ type: 'shole', shape: 'round', d: 200, p: P(0, 0) }).length === 32, 'circle by 32 points');
    ok(
      XT.shole.keys(old).length === 1 && XT.shole.keys(old)[0].k === 'ins' && XT.shole.keys(old)[0].p === old.p,
      'one snap point'
    );
    ok(XT.shole.grips(old, f => f).length === 1 && !XT.shole.arcEdges(old), 'one grip, no arc edges');
    ok(
      XT.shole.group(old) === 'Отверстие в плите 260×160' &&
        XT.shole.group({ shape: 'round', d: 110 }) === 'Отверстие в плите Ø110',
      'names as before'
    );
    for (const k of Object.keys(rows)) delete rows[k];
    XT.shole.spec({ ...old, id: 1 }, put);
    ok(
      JSON.stringify(Object.entries(rows).map(([k, r]) => k + '=' + r.name)) ===
        JSON.stringify([
          `Отверстия и проходки|shrect200=Проём 260×160 в плите ${TH} мм`,
          'Отверстия и проходки|shf200=Противопожарная муфта / огнезащитная заделка 260×160'
        ]),
      'specification rows and keys as before: ' + JSON.stringify(Object.entries(rows).map(([k, r]) => k + '=' + r.name))
    );
    drawEnt(old);
    ok(JSON.stringify(old) === snap, 'reading an old opening does not change it');
    ok(build3(old).raw.length > 0, '3D of an old opening');

    /* ---- 11. a polyline: its bulges stay in step with its points (the same vertex editing) ---- */
    const pl = addEnt({
      type: 'pline',
      pts: [P(0, 9000), P(1000, 9000), P(1000, 10000), P(0, 10000)],
      b: [0, 1, 0, 0],
      closed: true,
      layer: '0'
    });
    ok(XT.pline.arcEdges(pl) && hasArcEdges(pl), 'a polyline has arc edges');
    const pa = Math.abs(plineArea(pl));
    addVertex(pl, 0);
    ok(
      pl.pts.length === 5 && pl.b.length === 5 && pl.b[0] === 0 && pl.b[1] === 0 && pl.b[2] === 1,
      'bulges follow a new vertex: ' + pl.b
    );
    ok(near(Math.abs(plineArea(pl)), pa, 1e-6), 'the arc is on its segment');
    addVertex(pl, 2);
    ok(
      pl.pts.length === 6 &&
        near(pl.b[2], Math.tan(Math.PI / 8)) &&
        near(pl.b[3], Math.tan(Math.PI / 8)) &&
        near(Math.abs(plineArea(pl)), pa, 1e-3),
      'a vertex on the arc of a polyline'
    );
    removeVertex(pl, 1);
    ok(
      pl.pts.length === 5 && pl.b.length === 5 && near(pl.b[1], Math.tan(Math.PI / 8)) && pl.b[0] === 0,
      'bulges follow a removed vertex: ' + pl.b
    );
    // a polyline without bulges gets none
    const pl2 = addEnt({
      type: 'pline',
      pts: [P(0, 11000), P(1000, 11000), P(1000, 12000)],
      closed: false,
      layer: '0'
    });
    addVertex(pl2, 0);
    removeVertex(pl2, 0);
    ok(pl2.pts.length === 3 && pl2.b === undefined, 'no bulges appear in a plain polyline');

    /* ---- 11a. a project file from outside: the free outline is kept, text in its numbers is cleaned ---- */
    {
      const doc = {
        ents: [
          {
            id: 1,
            type: 'shole',
            shape: 'free',
            pts: [
              { x: 0, y: 0 },
              { x: '1000', y: 0 },
              { x: 1000, y: '<b>' },
              { x: 0, y: 1000 }
            ],
            b: [0, '0.5', '<i>', 0],
            layer: '0'
          }
        ],
        layers: [{ name: '0', on: true }]
      };
      const o = docSanitize(JSON.parse(JSON.stringify(doc))).ents[0];
      ok(
        o.shape === 'free' && o.pts.length === 4 && o.pts[1].x === 1000 && o.pts[2].y === undefined,
        'points: ' + JSON.stringify(o.pts)
      );
      ok(JSON.stringify(o.b) === '[0,0.5,0,0]', 'bulges: ' + JSON.stringify(o.b));
      const good = {
        id: 2,
        type: 'shole',
        shape: 'free',
        pts: fa.pts,
        b: fa.b,
        sleeve: false,
        fire: false,
        layer: 'Отверстия и проходки'
      };
      const g2 = docSanitize(JSON.parse(JSON.stringify({ ents: [good], layers: [] }))).ents[0];
      ok(JSON.stringify(g2) === JSON.stringify(good), 'a good outline passes unchanged');
    }

    /* ---- 12. several levels: an opening cuts the slabs of its own level only (3D and the specification of all levels) ---- */
    const lo = LV().cur;
    const A1 = slabArea(slab);
    ok(A1.n >= 2 && A1.holes > 5e6, 'the lower slab keeps its openings: ' + JSON.stringify(A1));
    const up = addLevel({});
    const slab2 = addEnt({
      type: 'slab',
      pts: [P(0, 0), P(8000, 0), P(8000, 6000), P(0, 6000)],
      th: TH,
      z: lvCur().top,
      layer: ensureLayer('Перекрытия')
    });
    ok(
      slabArea(slab2).n === 0 && near(slabArea(slab2).net, gross) && slabHoles(slab2).length === 0,
      'the upper slab has no openings'
    );
    switchLevel(lo, true);
    themeState.UI.specLv = 'all';
    for (const k of Object.keys(rows)) delete rows[k];
    specAllLevels(() => {
      for (const e of S.ents) if (e.type === 'slab') XT.slab.spec(e, put);
    });
    ok(
      near(rows['Конструкции|s' + TH].q, (A1.net + gross) / 1e6, 1e-9) && rows['Конструкции|s' + TH].ids.length === 2,
      'specification of all levels: ' + rows['Конструкции|s' + TH].q + ' = ' + (A1.net + gross) / 1e6
    );
    ok(
      near(
        withLevel(up.id, () => slabArea(slab2).net),
        gross
      ) && near(slabArea(slab).net, A1.net),
      'each level by itself'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
