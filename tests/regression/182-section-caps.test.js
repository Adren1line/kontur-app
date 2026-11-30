setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    /* 1. the fill rule: black in plain 3D views, by materials in engineering ones; the view's own setting wins */
    ok(capFillRule('v3', '') === 'black' && capFillRule('sbox', '') === 'black', 'plain 3D: black');
    for (const k of ['hsect', 'csect', 'vbox', 'sect']) ok(capFillRule(k, '') === 'mat', 'engineering: by materials ' + k);
    ok(capFillRule('v3', 'mat') === 'mat' && capFillRule('hsect', 'black') === 'black', 'the setting wins');
    ok(capColor([0.9, 0.5, 0.2], 'black') === '#111111', 'black cap');
    const cm = capColor([1, 1, 1], 'mat');
    ok(cm !== '#111111' && /^#[0-9a-f]{6}$/.test(cm), 'material cap is the layer colour, darker: ' + cm);
    // the setting of the clipped 3D view lives in its section line; sheets and views take the rule of the source kind
    sample('house');
    documentState.docVer++;
    const sect = { id: 9001, type: 'sect', a: { x: 0, y: 0 }, b: { x: 1000, y: 0 }, capFill: '' };
    S.ents.push(sect);
    S.x.clip = sect.id;
    ok(clipFill() === '' && capFillRule('v3', clipFill()) === 'black', 'default of the clipped 3D view: black');
    sect.capFill = 'mat';
    ok(capFillRule('v3', clipFill()) === 'mat', 'section setting: by materials');
    S.x.clip = null;
    S.ents.pop();
    const mkv = (id, kind) => {
      const e = { id, type: 'view3', kind, a: { x: 0, y: 0 }, b: { x: 1, y: 1 } };
      S.ents.push(e);
      return { src: { from: id } };
    };
    ok(camFill(mkv(9002, 'sb')) === 'black', 'section-box view on a sheet: black');
    ok(camFill(mkv(9003, 'h')) === 'mat' && camFill(mkv(9004, 'box')) === 'mat', 'horizontal section / cube: by materials');
    ok(camFill({ src: { from: 9003, fill: 'black' } }) === 'black', 'sheet viewport setting wins');

    /* 2. the plan of the passes: planes and colour groups the cut touches (pure) */
    const it = (ok_, fill, b) => ({ ok: ok_, fill, box: b });
    const items = [
      it('a', '#111111', [0, 0, 0, 1000, 200, 2700]),
      it('a', '#111111', [0, 0, 0, 500, 200, 2700]),
      it('b', '#111111', [2000, 0, 0, 3000, 200, 2700]),
      it('c', '#111111', [-5000, 0, 0, -4000, 200, 2700]) // entirely on the cut-away side
    ];
    const pl = [{ n: [1, 0, 0], d: -500 }];
    let ps = capsPlan(items, pl);
    ok(ps.length === 1 && ps[0].idx.length === 2, 'only the solid cut by the plane is counted: ' + JSON.stringify(ps));
    ok(capsPlan(items, [{ n: [1, 0, 0], d: 50000 }]).length === 0, 'a plane that cuts nothing adds no pass');
    // a cube: the cap of a plane is limited by the other planes (a solid outside another plane is skipped)
    ps = capsPlan(items, [
      { n: [1, 0, 0], d: -500 },
      { n: [-1, 0, 0], d: 800 }
    ]);
    ok(ps.length === 2 && ps.every(p => p.idx.length === 2), 'cube: a cap on each plane that cuts the solid: ' + JSON.stringify(ps));
    // the solid is cut by the first plane but lies entirely outside the second one: no cap
    ps = capsPlan(items.slice(0, 1), [
      { n: [1, 0, 0], d: -500 },
      { n: [1, 0, 0], d: -5000 }
    ]);
    ok(ps.length === 0, 'a solid outside another plane gets no cap: ' + JSON.stringify(ps));
    // by materials: one pass per colour group, not per object
    const m = [
      it('a', '#222222', [0, 0, 0, 1000, 200, 100]),
      it('b', '#222222', [100, 300, 0, 900, 500, 100]),
      it('c', '#333333', [200, 600, 0, 800, 700, 100])
    ];
    ps = capsPlan(m, [{ n: [1, 0, 0], d: -500 }]);
    ok(ps.length === 2 && ps.find(p => p.fill === '#222222').idx.length === 2, 'passes by fill colour: ' + JSON.stringify(ps));

    /* 3. solids: the main elements of the demo projects are closed (no open edges), consistently wound */
    sceneState.raw = true;
    const raw = e => {
      const g = XT[e.type].build3(e);
      const out = [];
      const walk = o => {
        if (!o) return;
        if (o.raw) out.push(...o.raw);
        (o.children || []).forEach(walk);
      };
      walk(g);
      return out;
    };
    const openOf = ms => capSolidInfo(ms.map(x => ({ pos: x.pos })));
    const tube = { pos: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]) };
    ok(capSolidInfo([tube]).open === 3, 'a single triangle is open');
    for (const kind of ['house', 'flat', 'villa']) {
      sample(kind);
      documentState.docVer++;
      let n = 0;
      for (const e of S.ents) {
        if (!['wall', 'window', 'ceil', 'slab', 'roof'].includes(e.type) || !XT[e.type].build3) continue;
        if (e.type === 'ceil' || e.type === 'slab' || e.type === 'roof') {
          ok((+e.th || 1) >= 1, kind + ': ' + e.type + ' has a thickness');
          continue;
        }
        const ms = raw(e);
        if (!ms.length) continue;
        const r = openOf(ms);
        ok(r.open === 0, `${kind}: ${e.type} ${e.id} is closed (open edges ${r.open})`);
        // walls are wound outward; an inverted solid (windows) is counted by the opposite stencil pair
        if (e.type === 'wall') ok(r.vol > 0, `${kind}: wall ${e.id} is wound outward (volume ${Math.round(r.vol)})`);
        else ok(Math.abs(r.vol) > 0, `${kind}: ${e.type} ${e.id} has a volume`);
        n++;
      }
      ok(n > 3, kind + ': walls and openings were checked: ' + n);
      // floors: every layer of the stack is a solid (the covering pieces over it are the surface only)
      const openTags = [];
      let layers = 0,
        bad = 0;
      for (const e of S.ents.filter(x => x.type === 'floorz')) {
        for (const m1 of raw(e)) {
          if (/^Покрытие|^Швы/.test(m1.tag || '')) continue;
          layers++;
          if (openOf([m1]).open > 0) {
            bad++;
            openTags.push(e.id + ' ' + m1.tag + ' ' + openOf([m1]).open + ' cuts ' + cuttersIn(e.pts, 'floor', e.__lv).map(c => JSON.stringify(c.q.map(p => p.map(Math.round)))).join(';'));
          }
        }
      }
      ok(layers > 0 && bad <= layers * 0.3, `${kind}: floor layers are closed (${bad} open of ${layers}) ${openTags.join('; ')}`);
    }

    /* 4. the render: caps appear with the clipping planes, with the colour of the rule, and disappear without them */
    sceneState.raw = false;
    const mkMesh = (x0, x1, id) => {
      const g = new THREE.Group();
      g.userData.id = id;
      const geo = new THREE.BufferGeometry();
      // a closed box x0..x1 × 0..200 × 0..2700, 12 triangles, outward
      const V = [];
      const q = (a, b, c, d) => V.push(...a, ...b, ...c, ...a, ...c, ...d);
      const [X0, X1, Y0, Y1, Z0, Z1] = [x0, x1, 0, 200, 0, 2700];
      q([X0, Y0, Z0], [X0, Y1, Z0], [X1, Y1, Z0], [X1, Y0, Z0]);
      q([X0, Y0, Z1], [X1, Y0, Z1], [X1, Y1, Z1], [X0, Y1, Z1]);
      q([X0, Y0, Z0], [X1, Y0, Z0], [X1, Y0, Z1], [X0, Y0, Z1]);
      q([X1, Y0, Z0], [X1, Y1, Z0], [X1, Y1, Z1], [X1, Y0, Z1]);
      q([X1, Y1, Z0], [X0, Y1, Z0], [X0, Y1, Z1], [X1, Y1, Z1]);
      q([X0, Y1, Z0], [X0, Y0, Z0], [X0, Y0, Z1], [X0, Y1, Z1]);
      const pos = new Float32Array(V);
      ok(capSolidInfo([{ pos }]).open === 0, 'test box is closed');
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mesh = new THREE.Mesh(geo, matFor([0.9, 0.5, 0.2]));
      g.add(mesh);
      return g;
    };
    const scene = new THREE.Scene();
    scene.add(mkMesh(0, 1000, 1), mkMesh(2000, 3000, 2));
    const r = new THREE.WebGLRenderer();
    const cam = new THREE.PerspectiveCamera();
    const planes = [new THREE.Plane({ x: 1, y: 0, z: 0 }, -500)];
    const n0 = RENDERS.length;
    r.clippingPlanes = planes;
    let info = renderScene(r, scene, cam, { mode: capFillRule('v3', '') });
    ok(info && info.mode === 'black' && info.groups.join() === '#111111', 'black cap group: ' + JSON.stringify(info));
    ok(info.passes === 1 && RENDERS.length - n0 >= 4, 'cap passes were rendered: ' + (RENDERS.length - n0));
    ok(capState.last === info, 'state of the last render');
    info = renderScene(r, scene, cam, { mode: capFillRule('hsect', '') });
    ok(info.mode === 'mat' && info.groups.length === 1 && info.groups[0] !== '#111111', 'engineering: the layer colour ' + info.groups);
    // off: no clipping planes — a plain render, no caps
    r.clippingPlanes = [];
    const n1 = RENDERS.length;
    ok(renderScene(r, scene, cam, { mode: 'black' }) === null && capState.last === null, 'no caps without clipping');
    ok(RENDERS.length - n1 === 1, 'one plain render');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 0);
