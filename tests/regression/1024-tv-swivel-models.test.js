// Swivel TV bracket «Soporte TV Pared / TV Bracket» as a model with kinematics (batch ft1; the pattern of the Blum hinges, tests 900, 901): the record (the parts, the three vertical
// pivots found in the geometry, the lengths of the arms, the VESA holes, the limits), the pose from the reach and the turn of the TV (the inverse kinematics of the two-link chain), the
// limits (folded … sum of the arms, the turn until the TV meets the wall or the arms), the checks of the program (held values, the VESA plate), seven poses: the lengths of the links
// stay (≤ 0.5 mm), the parts do not pass through each other or through the wall (by the vertices of the baked model), the VESA plate is parallel to the screen, the TV hangs on the plate;
// the old graphics is gone, the old project builds, the rows of the specification and the other brackets did not change.
(async () => {
  try {
    // the document is made in the boot (deferred): addEnt runs the hooks of an edit, which read the levels of it
    await new Promise(r => setTimeout(r, 300));
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const D2 = Math.PI / 180;
    const tvE = (o = {}) => addEnt({ type: 'tv', mount: 'wall', bracket: 'swivel', diag: 43, zc: 1300, p: P(500, 2000), rot: 0, layer: ensureLayer('Мебель'), ...o });
    const tvTags = e => {
      const mb = MB();
      tvBuild(e, mb);
      const tags = new Set();
      for (const m of mb.meshes()) tags.add(m.tag);
      return { tags: [...tags], meshes: mb.meshes() };
    };
    // --- 0. before the model is loaded: the old drawn arms are gone, a plain stand-in of the shapes of the record stands; an old project (the fields of the old TV) builds
    const old = tvE({ diag: 55, ext: 300, swa: 0, zc: 1150 });
    let r = tvTags(old);
    ok(!r.tags.includes('Кронштейн телескопический: настенная плита') && !r.tags.includes('Рычаги (2 звена)') && !r.tags.includes('Плита VESA'), 'the old drawn swivel bracket is gone: ' + r.tags.join('|'));
    ok(r.tags.includes('Кронштейн поворотный (модель загружается)'), 'the stand-in while the model loads: ' + r.tags.join('|'));
    ok(r.tags.some(t => /^Телевизор/.test(t)) && r.tags.includes('Экран'), 'the TV is drawn');
    ok(tvOff(old) === 370, 'ext 300 stands the rear of the TV 370 mm from the wall as before: ' + tvOff(old));
    // --- 1. the record
    const rec = libModelInfo('soporte-swivel');
    ok(rec && rec.type === 'tvfix' && rec.brand === '—' && rec.art === 'уточнить' && !rec.def, 'record of the swivel bracket (brand and article are not in the source)');
    ok(rec.parts.join() === 'wall,head,arm1,arm2,wallPin,arm1Pin,arm2Pin', 'parts: ' + rec.parts);
    const kin = rec.meta.kin;
    ok(kin.type === 'swivel2' && kin.axis === 'z' && kin.pins.length === 3 && kin.elbow === 1, 'kin');
    near(kin.len.arm1, 261.8, 0.1, 'arm 1');
    near(kin.len.arm2, 183.48, 0.1, 'arm 2');
    const pn = id => kin.pins.find(p => p.id === id).p;
    near(Math.hypot(pn('p1')[0] - pn('p0')[0], pn('p1')[1] - pn('p0')[1]), kin.len.arm1, 0.01, 'the length of the arm 1 is the distance of the pivots');
    near(Math.hypot(pn('p2')[0] - pn('p1')[0], pn('p2')[1] - pn('p1')[1]), kin.len.arm2, 0.01, 'the length of the arm 2 is the distance of the pivots');
    ok(pn('p0')[0] === 0 && near(pn('p0')[1], 10, 0.1, 'the wall pivot is 10 mm from the wall') === undefined, 'the wall pivot is on x = 0');
    ok(kin.pins.every(p => p.r > 9 && p.r < 10.5), 'the pivots are cylinders of ~Ø20: ' + kin.pins.map(p => p.r));
    ok(kin.head.vesa.join() === '200,200' && rec.meta.vesaMax.join() === '200,200', 'VESA of the plate by the four holes: ' + kin.head.vesa);
    near(kin.head.nu, 8.48, 0.05, 'the plate in the file is turned by 8.5° from the wall pivot axis');
    near(kin.head.dN, 37.3, 0.2, 'the VESA field is 37.3 mm in front of the head pivot');
    near(kin.limits.dMax, kin.len.arm1 + kin.len.arm2, 0.01, 'the longest reach is the sum of the arms');
    ok(kin.limits.dMin > 140 && kin.limits.dMin < 170, 'the folded reach from the geometry: ' + kin.limits.dMin);
    ok(kin.limits.rel[0] < -90 && kin.limits.rel[1] > 90, 'the head turns against the arm 2 by ±100° before it meets the arm: ' + kin.limits.rel);
    // the baked model: the parts, no 'body', the wall plane, size (the builder refuses > 0.6 MB)
    const x = baker.findModels(path.join(ROOT, 'models', 'src')).find(k => k.json.id === 'soporte-swivel');
    const built = baker.buildModel(x.dir, x.json);
    ok(built.kmb.length < 0.6e6, 'size of the model: ' + built.kmb.length);
    const M = kmbDecode(ab(built.kmb));
    ok(!M.parts.body && ['wall', 'head', 'arm1', 'arm2'].every(k => M.parts[k] && M.parts[k].length), 'baked parts: ' + Object.keys(M.parts));
    ok(M.tris < 12000, 'triangles: ' + M.tris);
    const verts = id => {
      const out = [];
      for (const c of M.parts[id] || []) for (let i = 0; i < c.v.length; i += 3) out.push([c.v[i], c.v[i + 1], c.v[i + 2]]);
      return out;
    };
    const PV = {};
    for (const [role, ids] of Object.entries(kin.parts)) PV[role] = ids.flatMap(verts);
    near(Math.min(...PV.wall.map(v => v[1])), 0, 0.1, 'the wall bar lies on the wall plane');
    // the pivots lie in the geometry: the round end of the arm 1 around the wall pivot and around the elbow, the barrels of the arm 2 around the head pivot
    const onCircle = (vs, c, rr) => vs.filter(v => Math.abs(Math.hypot(v[0] - c[0], v[1] - c[1]) - rr) < 0.6).length;
    ok(onCircle(PV.arm1, pn('p0'), kin.pins[0].r) > 20, 'the arm 1 has a round end around the wall pivot');
    ok(onCircle(PV.arm1, pn('p1'), kin.pins[1].r) > 20, 'the arm 1 has a round end around the elbow');
    ok(onCircle(PV.arm2, pn('p1'), kin.pins[1].r) > 8, 'the arm 2 has a round end around the elbow');
    ok(onCircle(PV.arm2, pn('p2'), kin.pins[2].r) > 20, 'the arm 2 has a round end around the head pivot');
    libModelInject('soporte-swivel', M);
    // --- 2. the poses: the reach and the turn of the properties → held within the limits
    const deg = a => (a * 180) / Math.PI;
    const pose = (ext, swa, diag = 43) => {
      const e = tvE({ ext, swa, diag });
      return { e, R: tvSwPose(e, tvDims(e)) };
    };
    const A = pose(300, 0);
    ok(A.R.held.length === 0 && A.R.ext === 300 && A.R.sw === 0, 'inside the limits nothing is held');
    near(A.R.off, 370, 0.6, 'the rear of the TV at swa 0 stands 70 + ext from the wall, as before');
    near(deg(A.R.lim.sw[0]), -46.5, 1, 'the turn to the left at ext 300 for 43″');
    near(deg(A.R.lim.sw[1]), 37.5, 1, 'the turn to the right at ext 300 for 43″');
    ok(A.R.lim.ext[1] === 447, 'the longest reach (the sum of the arms) in the terms of ext: ' + A.R.lim.ext);
    ok(A.R.lim.ext[0] >= 154 && A.R.lim.ext[0] <= 175, 'the shortest reach (folded): ' + A.R.lim.ext);
    const fold = pose(0, 0).R,
      far = pose(900, 0).R;
    ok(fold.held.join() === 'ext' && fold.ext === fold.lim.ext[0], 'a reach below the folded pose is held at it');
    ok(far.held.join() === 'ext' && far.ext === 447, 'a reach beyond the arms is held at the sum of the arms');
    near(Math.hypot(far.P[2][0] - far.P[0][0], far.P[2][1] - far.P[0][1]), kin.len.arm1 + kin.len.arm2, 1, 'stretched: the pivots are on a line');
    const L = pose(300, -90).R,
      Rt = pose(300, 90).R;
    ok(L.held.join() === 'sw' && Rt.held.join() === 'sw', 'a turn beyond the limit is held');
    near(deg(L.sw), deg(A.R.lim.sw[0]), 0.01, 'held at the left limit');
    near(deg(Rt.sw), deg(A.R.lim.sw[1]), 0.01, 'held at the right limit');
    ok(deg(pose(450, 0).R.lim.sw[1]) > 70 && deg(pose(450, 0).R.lim.sw[0]) < -70, 'stretched out, the TV turns by more than 70° to both sides');
    ok(deg(pose(200, 0).R.lim.sw[1]) < 20, 'folded, the turn is small to the right (the elbow is on that side)');
    ok(deg(pose(300, 0, 65).R.lim.sw[1]) < deg(A.R.lim.sw[1]), 'a wider screen turns less: the width of the screen is counted');
    // --- 3. seven poses on the baked geometry
    const poses = [
      [0, 0],
      [450, 0],
      [300, -90],
      [300, 90],
      [300, 0],
      [230, 15],
      [380, -35]
    ];
    const hull = P => {
      const p = P.map(a => [a[0], a[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const lo = [];
      for (const q of p) {
        while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
        lo.push(q);
      }
      const up = [];
      for (const q of p.slice().reverse()) {
        while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
        up.push(q);
      }
      return lo.slice(0, -1).concat(up.slice(0, -1));
    };
    /** depth by which the point is inside the convex counter-clockwise polygon (negative: outside) */
    const inside = (H, p) => {
      let m = 1e9;
      for (let i = 0; i < H.length; i++) {
        const a = H[i],
          b = H[(i + 1) % H.length],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        m = Math.min(m, ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l);
      }
      return m;
    };
    const dd = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const moved = (R, role, vs) => {
      const f = swMap(R.kin, R.pose, role);
      return vs.map(v => f(v[0], v[1], v[2]));
    };
    const stats = [];
    for (const [ext, swa] of poses) {
      const { e, R } = pose(ext, swa);
      const tag = `ext ${ext} swa ${swa} → ${R.ext} / ${deg(R.sw).toFixed(1)}`;
      const [Q0, Q1, Q2] = R.P;
      // lengths: the links keep their size, the neighbours meet at the pivot
      near(dd(Q0, Q1), kin.len.arm1, 0.5, 'arm 1 ' + tag);
      near(dd(Q1, Q2), kin.len.arm2, 0.5, 'arm 2 ' + tag);
      const f1 = swMap(kin, R.pose, 'arm1'),
        f2 = swMap(kin, R.pose, 'arm2'),
        fh = swMap(kin, R.pose, 'head');
      near(dd(f1(...pn('p1'), 0), f2(...pn('p1'), 0)), 0, 0.05, 'the elbow is one point for both arms ' + tag);
      near(dd(f2(...pn('p2'), 0), fh(...pn('p2'), 0)), 0, 0.05, 'the head pivot is one point for the arm 2 and the head ' + tag);
      near(dd(f1(...pn('p0'), 0), Q0), 0, 0.05, 'the wall pivot stays ' + tag);
      // rigid parts: the distances between the vertices of a part do not change (≤ 0.5 mm)
      for (const role of ['arm1', 'arm2', 'head']) {
        const vs = PV[role],
          ws = moved(R, role, vs);
        let worst = 0;
        for (let k = 0; k < 40; k++) {
          const i = (k * 7919) % vs.length,
            j = (k * 104729 + 13) % vs.length;
          worst = Math.max(worst, Math.abs(Math.hypot(...vs[i].map((c, m) => c - vs[j][m])) - Math.hypot(...ws[i].map((c, m) => c - ws[j][m]))));
        }
        ok(worst <= 0.5, `${role} is rigid (${worst}) ${tag}`);
      }
      // no part through the wall
      const W = {};
      for (const role of ['wall', 'arm1', 'arm2', 'head']) W[role] = moved(R, role, PV[role]);
      for (const role of Object.keys(W)) ok(Math.min(...W[role].map(v => v[1])) >= -0.3, `${role} does not go through the wall ${tag}`);
      // no part inside another by the vertices (the pairs that do not share a pin; the straps of the arm 1 and the gap between them are taken apart by height)
      const slabs = kin.shapes.arm1.z;
      const inSlab = (v, s) => v[2] >= s[0] - 0.5 && v[2] <= s[1] + 0.5;
      const test = (A_, B_, hullOf, name) => {
        const H = hull(hullOf);
        let deepest = -1e9;
        for (const v of B_) deepest = Math.max(deepest, inside(H, v));
        ok(deepest <= 0.6, `${name} meet (vertex ${deepest.toFixed(2)} mm inside) ${tag}`);
        void A_;
      };
      for (const s of slabs) {
        const a1 = W.arm1.filter(v => inSlab(v, s));
        const zIn = v => v[2] >= s[0] && v[2] <= s[1];
        test(0, W.head.filter(zIn), a1, 'arm 1 and the head');
        test(0, a1, W.head.filter(v => inSlab(v, s)), 'the head and the arm 1');
        test(0, W.wall.filter(zIn).filter(v => v[1] > 0.5).concat([]), a1.filter(v => dd(v, Q0) > 12), 'arm 1 and the wall bar');
      }
      test(0, W.head.filter(v => dd(v, Q2) > 20), W.arm2.filter(v => dd(v, Q2) > 14), 'arm 2 and the head');
      test(0, W.arm2.filter(v => dd(v, Q2) > 14), W.head.filter(v => dd(v, Q2) > 20), 'the head and arm 2');
      test(0, W.wall, W.arm2, 'arm 2 and the wall bar');
      // the VESA plate is parallel to the screen: the ears on the left and on the right stand on one plane, the normal of the screen is that plane's
      const n = [-Math.sin(R.sw), Math.cos(R.sw)],
        rr = [Math.cos(R.sw), Math.sin(R.sw)],
        C = R.foot.C;
      const proj = (v, a) => (v[0] - C[0]) * a[0] + (v[1] - C[1]) * a[1];
      const left = W.head.filter(v => proj(v, rr) < -90 && Math.abs(v[2]) > 85),
        right = W.head.filter(v => proj(v, rr) > 90 && Math.abs(v[2]) > 85);
      const fl = Math.max(...left.map(v => proj(v, n))),
        fr = Math.max(...right.map(v => proj(v, n)));
      near(fl, fr, 0.7, 'the VESA plate is parallel to the screen ' + tag);
      near(fl, 0, 0.7, 'the front of the plate is at the VESA field of the pose ' + tag);
      // the TV hangs on the plate: the back of the rear cover on the plane of the ears, the body behind the centre of the bracket pose
      const mb = MB();
      tvBuild(e, mb);
      const rear = mb.meshes().filter(m => m.tag === 'Корпус (задняя крышка)');
      ok(rear.length, 'rear cover');
      let nb = 1e9,
        xs = [];
      for (const m of rear) for (let i = 0; i < m.pos.length; i += 3) ((nb = Math.min(nb, (m.pos[i] - C[0]) * n[0] + (m.pos[i + 1] - C[1]) * n[1])), xs.push((m.pos[i] - C[0]) * rr[0] + (m.pos[i + 1] - C[1]) * rr[1]));
      near(nb, 0, 0.7, 'the back of the TV rests on the plate ' + tag);
      near((Math.min(...xs) + Math.max(...xs)) / 2, 0, 1.5, 'the TV is centred on the VESA field ' + tag);
      // the TV does not enter the wall; the old graphics is not drawn
      let ymin = 1e9;
      for (const m of mb.meshes()) if (/^(Телевизор|Экран|Корпус)/.test(m.tag)) for (let i = 1; i < m.pos.length; i += 3) ymin = Math.min(ymin, m.pos[i]);
      ok(ymin >= 2.5, 'the TV does not enter the wall: ' + ymin + ' ' + tag);
      const tags = tvTags(e).tags;
      ok(!tags.includes('Рычаги (2 звена)') && !tags.includes('Плита VESA') && !tags.includes('Кронштейн поворотный (модель загружается)'), 'only the model is drawn ' + tag);
      ok(tags.includes('Кронштейн поворотный: плечо 1') && tags.includes('Кронштейн поворотный: плечо 2') && tags.includes('Кронштейн поворотный: головка с пластиной VESA') && tags.includes('Кронштейн поворотный: настенная планка'), 'parts of the model drawn: ' + tags.join('|'));
      stats.push(`${ext}/${swa}→${R.ext}/${deg(R.sw).toFixed(1)}`);
    }
    // the check itself sees a collision (the test is not empty): the arms folded below the limit go through the plate
    const bad = swSolve(kin, [0, pn('p0')[1] + 100], Math.PI / 2);
    ok(swHits(kin, bad).length > 0, 'the geometry check sees the arms in the plate: ' + swHits(kin, bad));
    const Wb = {};
    for (const role of ['arm1', 'head']) Wb[role] = moved({ kin, pose: bad }, role, PV[role]);
    let deep = -1e9;
    {
      const H = hull(Wb.arm1.filter(v => v[2] > 40));
      for (const v of Wb.head.filter(v => v[2] > 40)) deep = Math.max(deep, inside(H, v));
    }
    ok(deep > 3, 'the vertex check sees it too: ' + deep);
    // --- 4. the 2D plan, the position of the TV in the plan, the checks and the panel
    const turned = pose(300, 30).e;
    const pp = XT.tv.sample(turned);
    ok(pp.length === 4, 'the outline of the TV in plan');
    const mid = pose(300, 0).e;
    const chk = tvChecks(mid).filter(([l]) => l !== 'info').map(m => m[1]);
    ok(TVSW.vesaCheck === false && !chk.some(m => /Пластина VESA/.test(m)), 'the VESA remark is off by default (the owner has not decided): ' + chk.join('|'));
    TVSW.vesaCheck = true;
    const chk2 = tvChecks(pose(300, 0).e).filter(([l]) => l !== 'info').map(m => m[1]);
    ok(chk2.some(m => /Пластина VESA кронштейна по модели — отверстия 200×200 мм, у ТВ 43″ VESA 300×300/.test(m)), 'switched on: the plate is smaller than the VESA of a 43″ TV: ' + chk2.join('|'));
    ok(!tvChecks(pose(300, 0, 32).e).some(([, m]) => /Пластина VESA/.test(m)), 'a 32″ TV (VESA 200×200) fits the plate');
    TVSW.vesaCheck = false;
    const held = tvChecks(pose(300, 90).e).filter(([l]) => l === 'warn').map(m => m[1]);
    ok(held.some(m => /поворот экрана 90° вне пределов -46…37° при вылете 300 мм/.test(m) || /поворот экрана 90° вне пределов -4\d…3\d° при вылете 300 мм/.test(m)), 'the held turn is reported: ' + held.join('|'));
    ok(tvChecks(pose(0, 0).e).some(([, m]) => /вылет 0 мм вне пределов \d+…447 мм/.test(m)), 'the held reach is reported');
    ok(!tvChecks(pose(300, 20, 32).e).some(([, m]) => /вне пределов/.test(m)), 'inside the limits there is no remark');
    const html = String(XT.tv.panel(pose(300, 0).e));
    ok(/Пределы вылета/.test(html) && /165…447 мм/.test(html) && /Пределы поворота/.test(html) && /-46…38°|-47…38°|-46…37°|-47…37°/.test(html) && /Пластина VESA кронштейна/.test(html), 'the panel shows the limits and the plate: ' + html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 600));
    // --- 5. the specification, the other brackets and an old project
    const spec = [];
    XT.tv.spec(tvE({ diag: 55 }), (s_, k, init) => spec.push(init.name), 1);
    ok(spec.some(t => /^Кронштейн телескопический поворотный \(выдвижной\), VESA до 400×300, нагрузка ≥ \d+ кг$/.test(t)), 'the row of the swivel bracket keeps its name: ' + spec.join('|'));
    ok(tvFixId({ diag: 32 }) === 'flat-421' && tvFixId({ diag: 43 }) === 'peerless-sf640' && tvFixId({ diag: 65 }) === 'flat-843', 'the choice of the flat brackets is as before');
    ok(tvOff(tvE({ bracket: 'fixed', diag: 43 })) === 31 && tvOff(tvE({ bracket: 'tilt' })) === 60, 'the offsets of the fixed and the tilting brackets are as before');
    ok(tvTags(tvE({ bracket: 'tilt' })).tags.includes('Кронштейн наклонный'), 'the tilting bracket is still drawn (no model for it yet)');
    ok(XT.tv.k3(tvE({ bracket: 'swivel' })) && !XT.tv.k3(tvE({ bracket: 'fixed', diag: 43 })), 'k3 follows the model of the bracket');
    r = tvTags(old);
    ok(r.tags.includes('Кронштейн поворотный: плечо 1') && tvOff(old) === 370, 'the old project shows the model with the old numbers');
    ok(libModelsOf('furniture', 'tvfix').length === 4, 'four TV brackets in the library: ' + libModelsOf('furniture', 'tvfix').map(m => m.id));
    console.log(stats.join(' · '));
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
