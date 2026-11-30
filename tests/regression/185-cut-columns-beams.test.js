setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('house');
    documentState.docVer++;
    sceneState.raw = true;
    const walk = (o, out) => {
      if (!o) return out;
      if (o.raw) out.push(...o.raw);
      (o.children || []).forEach(x => walk(x, out));
      return out;
    };
    const L = 'Конструкции';
    const add = o => addEnt(Object.assign({ layer: L }, o));
    const P0 = P(1000, 100);
    const col = (k, o) => ({ type: 'col', p: P0, rot: 0, shape: 'rect', w: 300, d: 300, h: 2700, z: 0, mat: 'rc', rebar: { n: 4, d: 16, cover: 25 }, ...o });
    const bm = o => ({ type: 'beam', a: P(0, 0), b: P(3000, 0), w: 200, h: 400, zt: 2700, mat: 'rc', ...o });
    const cases = {
      'колонна прямоугольная': col(0, { w: 400, d: 300 }),
      'колонна круглая': col(0, { shape: 'round', w: 400, d: 400 }),
      'колонна брус': col(0, { mat: 'wood', w: 200, d: 200 }),
      'колонна кирпич': col(0, { mat: 'brick', w: 380, d: 380 }),
      'колонна двутавр К': col(0, { mat: 'steel', st: { fam: 'ik', size: '25К1', fire: 'paint' } }),
      'колонна двутавр Б': col(0, { mat: 'steel', st: { fam: 'ib', size: '30Б1', fire: 'paint' } }),
      'колонна труба': col(0, { mat: 'steel', st: { fam: 'sq', size: '120×120×5', fire: 'paint' } }),
      'колонна сталь в бетоне': col(0, { mat: 'steel', st: { fam: 'ik', size: '25К1', fire: 'conc' } }),
      'ригель ж/б': bm({}),
      'ригель сталь': bm({ w: 150, h: 300, mat: 'steel', st: { fam: 'ib', size: '30Б1', fire: 'paint' } }),
      'ригель брус': bm({ mat: 'wood', h: 300 })
    };
    /* 1. the bodies of columns and beams are closed (no open edges): the stencil cap counts them */
    const owner = { userData: { id: 1 } };
    const asMesh = m => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.pos), 3));
      return new THREE.Mesh(g, matFor([0.5, 0.5, 0.5]));
    };
    const counted = (e, label, loose) => {
      const ms = walk(XT[e.type].build3(e), []);
      ok(ms.length > 0, label + ': has meshes');
      const r = capSolidInfo(ms.map(x => ({ pos: x.pos })));
      ok(r.open === 0, `${label}: closed (open edges ${r.open})`);
      if (!loose) ms.forEach(m => ok(capSolidInfo([{ pos: m.pos }]).open === 0, `${label}: ${m.tag} closed on its own`));
      // every mesh is taken by the stencil (by its own winding)
      const meshes = ms.map(asMesh);
      const c = capSolidMeshes({ userData: {} }, meshes);
      ok(c.pos.size + c.neg.size === meshes.length, `${label}: all ${meshes.length} meshes are counted (${c.pos.size + c.neg.size})`);
      return ms;
    };
    for (const [k, c] of Object.entries(cases)) {
      const e = add(c);
      if (XT[e.type].onSet) XT[e.type].onSet(e, '', null);
      counted(e, k);
    }
    // the same for what the cut passes through besides: stairs (all kinds), solid bodies
    for (const kind of ['straight', 'L', 'U', 'spiral']) {
      const e = addEnt({ type: 'stair', kind, ...stairDefaults(), p: P(0, 0), rot: 0, layer: S.cur });
      counted(e, 'лестница ' + kind);
    }
    {
      const e = newSolid([P(0, 0), P(500, 0), P(500, 300), P(0, 300)], 0, 800, 'conc');
      S.ents.push(e);
      counted(e, 'тело', true);
    }
    // a clockwise outline of a prism is closed as well as a counter-clockwise one
    for (const poly of [
      [[0, 0], [100, 0], [100, 50], [50, 50], [50, 100], [0, 100]],
      [[0, 0], [0, 100], [50, 100], [50, 50], [100, 50], [100, 0]]
    ]) {
      const mb = MB();
      prismPoly(mb, poly, (a, b, t) => [a, b, t], 0, 30, '#888');
      const ms = mb.meshes();
      ok(capSolidInfo(ms.map(x => ({ pos: x.pos }))).open === 0, 'prismPoly: closed for either winding');
    }

    /* 2. the cutaway: columns are cut, a beam across the cut is cut, a beam wholly above is hidden */
    sceneState.raw = false;
    sample('house'); // a clean project for the cut
    const cx = 2000,
      cy = 2000;
    const cC = add(col(0, { p: P(cx, cy), w: 400, d: 400 }));
    const cR = add(col(0, { p: P(cx + 600, cy), shape: 'round', w: 400, d: 400 }));
    const cS = add(col(0, { p: P(cx + 1200, cy), mat: 'steel', st: { fam: 'ik', size: '25К1', fire: 'paint' } }));
    const bAbove = add(bm({ a: P(cx - 500, cy + 300), b: P(cx + 1500, cy + 300), zt: 2700, h: 300 }));
    const bCross = add(bm({ a: P(cx - 500, cy + 600), b: P(cx + 1500, cy + 600), zt: 1500, h: 600 }));
    const bBelow = add(bm({ a: P(cx - 500, cy + 900), b: P(cx + 1500, cy + 900), zt: 1000, h: 300 }));
    documentState.docVer++;
    if (!V3.inited) init3D();
    sync3D(true);
    V3.ctl.target = new THREE.Vector3(cx + 3000, cy + 3000, 1000);
    V3.cam.position.set(cx - 1000, cy - 1500, 9000); // above, on the cut side of the columns
    const C = cutCfg();
    C.mode = 'cut';
    C.h = 1200;
    const vis = e => {
      const o = V3.objs.get(e.id);
      if (!o) throw new Error('no 3D object for ' + e.type + ' ' + e.id + ' zt ' + e.zt + ' in ents ' + !!byId(e.id) + ' n=' + S.ents.length);
      return o.obj.visible;
    };
    applyCut(null);
    ok(!vis(bAbove) && !V3.cutIds.has(bAbove.id), 'beam above the cut is hidden');
    ok(V3.cutIds.has(bCross.id) && vis(bCross), 'beam across the cut is cut (stays, clipped)');
    ok(V3.cutIds.has(cC.id) && V3.cutIds.has(cR.id) && V3.cutIds.has(cS.id), 'columns are cut');
    ok(!V3.cutIds.has(bBelow.id) && vis(bBelow), 'beam below the cut is left whole');
    // behind the view centre (the cut area is the camera side only) a crossing beam stays whole, but one above is hidden
    V3.cam.position.set(cx - 9000, cy - 9000, 9000);
    V3.ctl.target = new THREE.Vector3(cx - 4000, cy - 4000, 1000);
    applyCut(null);
    ok(!V3.cutIds.has(bCross.id), 'beam across the cut outside the cut area is whole');
    ok(!vis(bAbove), 'beam above the cut is hidden while the camera is above');
    V3.cam.position.set(cx - 1000, cy - 1500, 2000); // below the beam
    V3.ctl.target = new THREE.Vector3(cx + 3000, cy + 3000, 1000);
    applyCut(null);
    ok(!vis(bAbove), 'beam above the cut in the cut area is hidden');
    // low: all of them
    C.mode = 'low';
    V3.cam.position.set(cx + 6000, cy + 7000, 3000);
    applyCut(null);
    ok(V3.cutIds.has(bCross.id) && V3.cutIds.has(cC.id) && !vis(bAbove), 'low mode: cut everything above, hide the beam above');
    // off: nothing is hidden or cut, the beams come back
    C.mode = 'off';
    applyCut(null);
    ok(vis(bAbove) && vis(bCross) && !V3.cutIds.size, 'off: all as it was');

    /* 3. the caps: the cut columns and the cut beam are capped by the stencil, the walls keep their layer caps */
    C.mode = 'cut';
    V3.cam.position.set(cx - 1000, cy - 1500, 9000);
    V3.ctl.target = new THREE.Vector3(cx + 3000, cy + 3000, 1000);
    applyCut(null);
    renderCut(null);
    const info = capState.last;
    ok(info && info.mode === 'mat' && info.passes >= 1 && info.groups.length >= 1, 'cut elements are capped: ' + JSON.stringify(info));
    ok(info.groups.every(g => g !== '#111111'), 'by materials, not black: ' + info.groups);
    // the items of the capping: the column and the beam are among them, the wall is not
    const seen = new Set();
    const planes = [new THREE.Plane(new THREE.Vector3(0, 0, -1), V3.cutH)];
    for (const o of V3.root.children) o.visible = V3.cutIds.has(o.userData.id);
    for (const it of capItems(V3.scene, 'mat', own => (byId(own.userData.id) || {}).type === 'wall')) seen.add(it.own.userData.id);
    ok(seen.has(cC.id) && seen.has(cR.id) && seen.has(cS.id) && seen.has(bCross.id), 'column and beam groups are in the caps: ' + [...seen]);
    ok(![...seen].some(id => (byId(id) || {}).type === 'wall'), 'cut walls have their own caps');
    ok(capSolidMeshes(V3.objs.get(cC.id).obj, []).pos.size === 0, 'cache is per element');
    // the cap quad just covers the cut (a huge quad reaches behind the camera and loses the fill at close range)
    const q = planeQuad({ n: [0, 0, -1], d: 1200 }, [0, 0, 0, 1000, 400, 2700]);
    const qa = q.geometry.attributes.position.array;
    const xs = [0, 3, 6, 9].map(i => qa[i]),
      ys = [1, 4, 7, 10].map(i => qa[i]);
    ok([0, 3, 6, 9].every(i => Math.abs(qa[i + 2] - 1200) < 1e-6), 'the quad lies in the plane');
    ok(Math.min(...xs) > -200 && Math.max(...xs) < 1200 && Math.min(...ys) > -200 && Math.max(...ys) < 600, 'the quad is tight: ' + [...xs, ...ys].map(Math.round));
    ok(Math.min(...xs) <= 0 && Math.max(...xs) >= 1000 && Math.min(...ys) <= 0 && Math.max(...ys) >= 400, 'the quad covers the section');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 0);
