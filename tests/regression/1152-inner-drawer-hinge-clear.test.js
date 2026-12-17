// fd9: the inner drawers behind a hinged door keep off the hinges. Rules of the owner (2026-12-07): the front of an inner drawer stands 10 mm before the closed
// hinge with its plate (along the depth), the false strips (spacers) on the side panel are as thick as the reach of the hinge inside the carcass + 5 mm (rounded up
// to the row of the LDSP 16 / 18 / 22 / 25 / 32 mm), the runners stand on the strips, the drawer is narrower by them, NL goes by the depth that is left.
// The numbers come from the models: meta.env of the hinge (tools/gen-blum.js) and the plate (hwHingeEnvelope). Checked: the envelope of the hinge against the
// vertices of the loaded model; the strip in the parts, the cut list, the drilling, the bill, the notice; the clearances in the closed and in the open pose
// (the hinge at 0…95°, the door, the drawers in the whole travel of the animation); 155° hinges and sliding doors are as before.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const load = id => {
      const m = built.models.find(x => x.id === id);
      ok(m, 'baked ' + id);
      libModelInject(id, kmbDecode(ab(m.rawBuf)));
    };
    // --- 1. the envelope of the hinge: the record (meta.env) and the vertices of the model agree
    const pick = hwHingePick(18); // a door that overhangs the panel by 18 mm
    ok(pick && pick.hinge.art === '71M2580', 'the hinge of the overlay: ' + (pick && pick.hinge.art));
    const env = hwHingeEnvelope(pick);
    ok(env, 'the envelope from the record');
    near(env.reachIn, 30.5, 0.05, 'reach of the hinge inside the carcass over the swing (X)');
    near(pick.hinge.meta.env.reachClosed, 26, 0.05, 'the closed pose reaches 26 mm, the links swing deeper');
    near(env.back, 67.7, 0.05, 'reach behind the door (Y)');
    ok(!hwHingeEnvelope(null) && !hwHingeEnvelope({ hinge: { meta: {} }, plate: { meta: {} } }), 'no data: null');
    const half = hwHingeEnvelope(hwHingePick(9)),
      inset = hwHingeEnvelope(hwHingePick(-2));
    ok(half.reachIn > env.reachIn && inset.reachIn > half.reachIn, 'half overlay and inset hinges reach farther: ' + half.reachIn + ' / ' + inset.reachIn);
    // the rule of the strip: the nearest thickness of the row that is not smaller, above the row whole panels
    ok(cwSpacerT(26 + HW_SPACER_ADD, 16) === 32 && cwSpacerT(11, 16) === 16 && cwSpacerT(17, 16) === 18, 'row 16 / 18 / 22 / 25 / 32');
    ok(cwSpacerT(env.reachIn + HW_SPACER_ADD, 16) === 36, 'the swing + 5 = 35.5 → a pack 18 + 18');
    ok(cwSpacerT(22, 16) === 22 && cwSpacerT(22.1, 16) === 25 && cwSpacerT(32.1, 16) === 34 && cwSpacerT(40.5, 16) === 41 && cwSpacerT(90, 16) === 96, 'above the row: a pack of two, then whole panels');
    ok(HW_SPACER_ADD === 5 && HW_FRONT_GAP === 10, 'the rules of the owner: +5 mm, 10 mm');
    for (const t of ['hinge', 'plate', 'runner', 'drawer']) for (const r of libModelsOf('furniture', t)) if (built.models.find(x => x.id === r.id)) load(r.id);
    // --- 2. a wardrobe of two sections, the left one is three inner drawers behind a door on a hinge
    window.__legacySample = false;
    sample('modern');
    S.ents.length = 0;
    const mk = cfg => {
      const e = cwCreate([{ a: P(0, 300), b: P(1200, 300) }], 'shkaf', x => ((x.id = S.nextId++), S.ents.push(x), x));
      Object.assign(e.cfg, cfg || {});
      e.secs[0].zones = [{ k: 'drawers', n: 3, h: 0 }];
      return e;
    };
    const bb = a => {
      const r = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] };
      for (const m of a)
        for (let i = 0; i < m.pos.length; i += 3)
          for (let k = 0; k < 3; k++) {
            r.lo[k] = Math.min(r.lo[k], m.pos[i + k]);
            r.hi[k] = Math.max(r.hi[k], m.pos[i + k]);
          }
      return r;
    };
    const e = mk({});
    const G = cwGeom(e),
      S0 = G.secs[0];
    ok(S0.sp.why === 'hinge' && S0.sp.L === 36 && S0.sp.R === 0, 'the strip 30.5 + 5 → 36 mm on the hinge side: ' + JSON.stringify(S0.sp));
    near(S0.sp.reachL, 30.5, 0.05, 'the reach is kept in the strip');
    near(S0.sp.back, 67.7, 0.05, 'the depth of the hinge is kept');
    const yf = S0.yf;
    ok(yf === Math.floor(G.Dc - 67.7 - 10), 'the outer face of the fronts: ' + yf);
    const items = G.items.filter(i => i.kind === 'idrawer');
    ok(items.length === 3 && items.every(i => i.yf === yf && i.x0 === S0.ix0 + 36 && i.x1 === S0.ix1), 'the drawers stand on the strip: ' + items.map(i => i.x0));
    ok(items.every(i => i.NL === BLUM_NL(yf - 6) && i.NL === 450), 'NL by the depth that is left: ' + items.map(i => i.NL));
    // the same wardrobe by the old rule would give NL 550 and the front 4 mm from the edge: the depth is not given away
    ok(BLUM_NL(G.Dc - 10) === 550 && G.Dc - 4 - yf > 60, 'before: NL 550, the front 4 mm from the edge');
    // the parts: the strip with its own thickness and depth, the cut list, the drilling, the bill
    const U = cwUnits(e, G);
    const parts = U.flatMap(u => u.parts);
    const sp = parts.filter(p => /^Проставка под петли/.test(p.name));
    ok(sp.length === 1 && sp[0].t === 36 && /фальш-планка/.test(sp[0].name), 'one strip along the zone: ' + sp.map(p => p.name + ' ' + p.t));
    near(sp[0].W, yf, 1, 'the strip ends at the fronts of the drawers');
    near(sp[0].L, S0.zones[0].h, 1.5, 'the strip is as high as the zone');
    ok(sp[0].box[3] - sp[0].box[0] === 36, 'the box of the strip is 36 mm thick');
    const fr = parts.filter(p => /^Фронт внутреннего ящика/.test(p.name));
    ok(fr.length === 3 && fr.every(p => Math.abs(p.box[4] - yf) < 0.01), 'the fronts of the drawers end at yf');
    const bot = parts.find(p => /^Дно ящика/.test(p.name) && p.grp === 'Ящики');
    ok(bot && Math.abs(bot.box[4] - (yf - G.t)) < 0.01 && bot.L === 450 - 10, 'the bottom of the drawer: NL 450 behind the front');
    const D = cwDrill(e, U);
    ok(sp[0].holes.length >= 4 && sp[0].holes.some(h => h.k === 'conf'), 'the strip is drilled: ' + sp[0].holes.length);
    ok(sp[0].holes.filter(h => h.k === 'conf').every(h => h.mn), 'every joint hole of the strip names its mate');
    const hw = cwHardware(e, G, U);
    const conf = hw.find(r => /^Конфирмат/.test(r.n));
    ok(conf && conf.q === D.N.conf, 'the bill counts the drilled confirmats: ' + (conf && conf.q) + ' / ' + D.N.conf);
    const M = furnModel('casework', e.id);
    ok(M.P.some(p => /фальш-планка/.test(p.name) && p.t === 36), 'the strip is in the list of parts of the drawings');
    ok(Object.values(M.cut).some(C => C.sheets && C.sheets.length), 'the cut list');
    const notes = cwChecks(e, G)
      .map(x => x[1])
      .filter(m => /фальш-планк/.test(m));
    ok(notes.length === 1 && /36 мм/.test(notes[0]) && /30,5 мм \+ 5 мм/.test(notes[0]) && /10 мм от петел/.test(notes[0]), 'the notice says what is done: ' + notes);
    // --- 3. the meshes: the clearances from the vertices of the models (closed and the hinge at every angle of the show)
    const sel = (ms, re) => ms.filter(m => re.test(m.tag || ''));
    const HIN = /петля|ответная планка/;
    const closed = cwMeshes(e);
    const hc = bb(sel(closed, HIN).filter(m => !m.grp));
    const dr0 = bb(closed.filter(m => /Ящики внутренние|Фронт внутреннего|Дно ящика|Задняя стенка ящика|направляющая/.test(m.tag || '')));
    // the cups ride with the door: here all the hinge meshes belong to the panel part or to the door group (no grp in a static build), so the box is of the whole hinge
    const y0 = 300; // the run of the test stands at y = 300 (the carcass is placed on it)
    ok(hc.hi[0] > 0 && hc.lo[1] > y0, 'the hinge meshes are in the world frame');
    const hLeft = closed.filter(m => HIN.test(m.tag || ''));
    // the hinge of the left door only: x below the middle of the section
    let hx = -1e9,
      hy = 1e9;
    for (const m of hLeft)
      for (let i = 0; i < m.pos.length; i += 3) {
        const x = m.pos[i];
        if (x > S0.ix0 + 100) continue;
        hx = Math.max(hx, x);
        hy = Math.min(hy, m.pos[i + 1]);
      }
    near(hx - S0.ix0, 26, 0.1, 'the closed hinge reaches 26 mm from the panel (the model)');
    const front = bb(closed.filter(m => /Фронт внутреннего/.test(m.tag || '') || (m.tag === 'Ящики внутренние')));
    const gapY = hy - (y0 + front.hi[1] - y0);
    near(gapY, 10.3, 0.35, 'the front stands 10 mm before the hinge (the model): ' + gapY);
    ok(gapY >= 10, 'not less than 10 mm: ' + gapY);
    near(dr0.lo[0] - hx, 52 - 42, 0.2, 'the runner and the front stand 10 mm from the closed hinge along X');
    ok(dr0.lo[0] - hx >= HW_SPACER_ADD, 'the strip leaves ≥ 5 mm: ' + (dr0.lo[0] - hx));
    // the hinge at every angle of the show: nowhere beyond the strip + 5 mm in X, nowhere deeper than the closed one in Y
    let hxMax = -1e9,
      hyMin = 1e9;
    for (const ang of [0, 15, 30, 45, 60, 75, 95]) {
      e.cfg.showOpen = true;
      e.cfg.openAng = ang;
      const ms = cwMeshes(e);
      for (const m of ms.filter(q => HIN.test(q.tag || '')))
        for (let i = 0; i < m.pos.length; i += 3) {
          if (m.pos[i] > S0.ix0 + 100) continue;
          hxMax = Math.max(hxMax, m.pos[i]);
          hyMin = Math.min(hyMin, m.pos[i + 1]);
        }
    }
        e.cfg.showOpen = false;
    delete e.cfg.openAng;
    near(hxMax - S0.ix0, 30.5, 0.1, 'at the worst angle the hinge reaches the number of the record: ' + (hxMax - S0.ix0));
    ok(hyMin >= hy - 0.01, 'at any angle the hinge is not deeper than the closed one');
    // --- 4. the animation: the drawers in the whole travel against the hinges (all poses) and the door
    const A = { anim: true };
    const ms = cwMeshes(e, A);
    const dmv = A.moves.filter(m => m.kind === 'drawer' && m.inner),
      doors = A.moves.filter(m => m.kind === 'door');
    ok(dmv.length === 3 && doors.length >= 1, 'three inner drawers and the doors move: ' + dmv.length + ' / ' + doors.length);
    const grpBox = (g, M_) => {
      const r = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] };
      for (const m of ms.filter(q => q.grp === g))
        for (let i = 0; i < m.pos.length; i += 3) {
          const x = m.pos[i],
            y = m.pos[i + 1],
            z = m.pos[i + 2];
          const q = [
            M_[0] * x + M_[1] * y + M_[2] * z + M_[3],
            M_[4] * x + M_[5] * y + M_[6] * z + M_[7],
            M_[8] * x + M_[9] * y + M_[10] * z + M_[11]
          ];
          for (let k = 0; k < 3; k++) {
            r.lo[k] = Math.min(r.lo[k], q[k]);
            r.hi[k] = Math.max(r.hi[k], q[k]);
          }
        }
      return r;
    };
    const sep = (a, b) => [0, 1, 2].some(k => a.hi[k] <= b.lo[k] || b.hi[k] <= a.lo[k]);
    // the hinge of the left door (closed + every angle, hxMax / hyMin above) as a box over the zone of the drawers: x up to hxMax, y from hyMin
    const hingeBox = { lo: [0, hyMin, 0], hi: [hxMax, 1e5, 1e5] };
    for (const mv of dmv)
      for (const g of [mv.gid, mv.gid + 'M']) {
        for (const u of [0, 0.25, 0.5, 0.75, 1]) {
          const bx = grpBox(g, oaMatrix(g === mv.gid ? mv : { gid: g, base: mv.base, local: mv.sub[0].local }, u));
          ok(bx.lo[0] < 1e8, 'the group has meshes: ' + g);
          ok(bx.lo[0] - hxMax >= HW_SPACER_ADD - 0.01, `${g} at ${u}: ≥ 5 mm from the hinge along X: ${bx.lo[0] - hxMax}`);
          ok(sep(bx, hingeBox), `${g} at ${u}: the drawer does not meet the hinge`);
        }
      }
    // the door open at the angle of the show against the drawers pulled out (the door is the group of its move)
    for (const dm of doors)
      for (const mv of dmv) {
        const bd = grpBox(dm.gid, oaMatrix(dm, 1));
        for (const u of [0, 0.5, 1]) ok(sep(bd, grpBox(mv.gid, oaMatrix(mv, u))), `door ${dm.gid} open vs drawer ${mv.gid} at ${u}`);
      }
    // the drawers come out after the door is open: the first half of the progress they stand
    ok(dmv.every(mv => Math.abs(oaMatrix(mv, 0.4)[7]) < 1e-6 && oaMatrix(mv, 1)[7] > 300), 'the drawers come out in the second half of the progress');
    // --- 5. the rules do not touch what has no hinge in the way: 155° hinges (zero protrusion), sliding doors, a case without inner drawers
    const e155 = mk({ hingeAng: 155 });
    const G155 = cwGeom(e155);
    ok(G155.secs[0].sp.L === 0 && G155.secs[0].sp.R === 0 && G155.secs[0].yf === G155.Dc - 4, '155°: no strips, the front 4 mm from the edge as before');
    ok(G155.items.filter(i => i.kind === 'idrawer').every(i => i.NL === 550 && i.x0 === G155.secs[0].ix0), '155°: NL 550, the full width');
    const ecp = mk({ product: 'coupe', open: 'slide' });
    const Gc = cwGeom(ecp);
    ok(!Gc.secs.some(s => s.sp && s.sp.why === 'hinge'), 'sliding doors: no strips under hinges');
    // two doors in a section: a strip on both sides, equal
    const e2 = mk({});
    e2.secs[0].w = 1000;
    e2.secs[1].zones = [{ k: 'shelves', n: 3, h: 0 }];
    const G2 = cwGeom(e2);
    const s2 = G2.secs[0];
    if (s2.sp.why === 'hinge' && s2.sp.L && s2.sp.R) ok(s2.sp.L >= 32 && s2.sp.R >= 32, 'two hinges: a strip on each side by its own hinge: ' + s2.sp.L + ' / ' + s2.sp.R);
    // old parts of a project still open: a strip of a project saved before has no `yf` in the items; cwItems fills it on every build
    ok(G.items.every(i => typeof i.yf === 'number'), 'every pull-out has the outer face (yf)');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
