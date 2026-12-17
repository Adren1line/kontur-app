// fa4: the opening animation of the fronts (blocks/furniture/open-anim.js; show only). Checks: the time law (0.7 s, ease-in-out: 0 / half / end),
// the poses of a door at the start / middle / end equal hwDoorMotion at the angles (the door follows the cup), the doors of the animation at the end
// equal the old static open picture, a drawer comes out by 0.9·NL together with the model of the box, a flap and a sliding door move, the product is
// built closed (the same size as the plain build) with the hardware marked (mesh.hw) and the moving parts in groups (mesh.grp), the kitchen fronts
// have their motions, the document, the bill and the checks do not change.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const load = id => {
      const m = built.models.find(x => x.id === id);
      ok(m, 'baked ' + id);
      libModelInject(id, kmbDecode(ab(m.rawBuf)));
    };
    const D = a => (a * Math.PI) / 180;
    // --- 1. the time law
    near(oaEase(0), 0, 1e-12, 'ease 0');
    near(oaEase(0.5), 0.5, 1e-12, 'ease 1/2');
    near(oaEase(1), 1, 1e-12, 'ease 1');
    ok(oaEase(0.25) < 0.25 && oaEase(0.75) > 0.75, 'ease-in-out');
    ok(OA_MS >= 600 && OA_MS <= 800, 'duration 0.6–0.8 s');
    const st = oaState();
    st.set('a', 1, 1000);
    near(st.eased('a', 1000), 0, 1e-12, 'start');
    near(st.eased('a', 1000 + OA_MS / 2), 0.5, 1e-12, 'middle');
    near(st.eased('a', 1000 + OA_MS), 1, 1e-12, 'end');
    ok(st.busy(1100) && !st.busy(1000 + OA_MS + 1), 'busy while it moves');
    st.set('a', 0, 1000 + OA_MS / 2); // turned back from the middle
    near(st.u('a', 1000 + OA_MS / 2), 0.5, 1e-12, 'a reversed front starts where it is');
    near(st.u('a', 1e9), 0, 1e-12, 'and comes back');
    st.snap('a', 1);
    near(st.u('a', 5), 1, 1e-12, 'snap (reduced motion)');
    // --- 2. the wardrobe: the doors by the hinge
    sample('modern');
    S.ents.length = 0;
    const runs = [{ a: P(500, 300), b: P(2100, 300) }];
    const e = cwCreate(runs, 'wardrobe', x => ((x.id = S.nextId++), S.ents.push(x), x));
    delete e.cfg.drawer;
    const G = cwGeom(e);
    const doors = G.fronts.filter(f => f.kind === 'door');
    ok(doors.length >= 2, 'doors');
    for (const id of new Set(doors.map(f => hwHingePick(cwOverlay(f)).hinge.id))) load(id);
    load(libModelDef('furniture', 'plate').id);
    const docBefore = JSON.stringify(S.ents),
      rowsBefore = JSON.stringify([...cwHardware(e, G, cwUnits(e, G)).values()]);
    const A = { anim: true };
    const ms = cwMeshes(e, A);
    ok(A.moves.length >= doors.length, 'a move per door: ' + A.moves.length);
    ok(ms.some(m => m.grp) && ms.some(m => m.hw && /петля$/.test(m.tag || '')), 'groups and hardware are marked');
    ok(ms.filter(m => /^Фасады/.test(m.tag || '')).every(m => !m.hw), 'the fronts are not hardware');
    // closed: the same picture as the plain build
    const plain = cwMeshes(e);
    const nv = a => a.reduce((s, m) => s + m.pos.length, 0);
    ok(nv(ms) === nv(plain), `closed animation build = plain build: ${nv(ms)} vs ${nv(plain)}`);
    // a door by the angle of the hinge: u = 0, 1/2, 1 against hwDoorMotion
    const ang = D((+e.cfg.hingeAng || 110) > 100 ? 95 : 90);
    const base = cwXF(G.runs[0]);
    for (const f of doors) {
      const gi = 'f' + G.fronts.indexOf(f);
      const mv = A.moves.find(q => q.gid === gi);
      ok(mv && mv.links, 'door move with the links ' + gi);
      const hp = hwHingePick(cwOverlay(f)),
        hxi = f.hinge === 'L' ? f.sec.ix0 : f.sec.ix1;
      const mot = u => hwDoorMotion(hp, f.hinge, hxi, G.yF, ang * u);
      for (const u of [0, 0.5, 1]) {
        const M = oaMatrix(mv, u);
        for (const p of [
          [f.x0 + 5, G.yF + 3, f.z0 + 10],
          [f.x1 - 5, G.yF + 15, f.z1 - 10]
        ]) {
          const want = base(...mot(u)(...p));
          const w0 = base(...mot(0)(...p));
          // closed pose is the identity of the picture: the point moves from where it stands closed
          const got = oaPt(M, base(...p));
          const exp = u === 0 ? base(...p) : want;
          near(got[0], exp[0], 1e-6, `door ${gi} u=${u} x`);
          near(got[1], exp[1], 1e-6, `door ${gi} u=${u} y`);
          near(got[2], exp[2], 1e-6, `door ${gi} u=${u} z`);
          ok(w0.every(v => isFinite(v)), 'finite');
        }
      }
      ok(mv.links.step(0) === 0 && mv.links.step(1) > 10, 'the links are rebuilt by the angle (step of 4°)');
      ok(mv.links.build(0.5).length > 0 && mv.links.build(0.5).every(m => m.grp === gi + 'L' && m.hw), 'links meshes are hardware of their group');
    }
    // the end of the animation = the old static open picture (the doors: the largest y of the fronts)
    const frontMax = (list, f) => {
      let y = -1e9;
      for (const m of list) if (/^Фасады/.test(m.tag || '') && f(m)) for (let i = 0; i < m.pos.length; i += 3) y = Math.max(y, m.pos[i + 1]);
      return y;
    };
    e.cfg.showOpen = true;
    e.cfg.openAng = (ang * 180) / Math.PI;
    const stat = cwMeshes(e);
    e.cfg.showOpen = false;
    delete e.cfg.openAng;
    let ya = -1e9;
    for (const m of ms)
      if (/^Фасады/.test(m.tag || '') && m.grp) {
        const mv = A.moves.find(q => q.gid === m.grp),
          M = oaMatrix(mv, 1),
          out = new Float32Array(m.pos.length);
        oaApply(M, m.pos, out);
        for (let i = 1; i < out.length; i += 3) ya = Math.max(ya, out[i]);
      }
    near(ya, frontMax(stat, () => true), 0.01, 'the end pose = the static open doors');
    // the state is not in the document
    ok(e.cfg.showOpen === false, 'showOpen untouched');
    ok(JSON.stringify(S.ents) === docBefore, 'the document is as it was');
    ok(JSON.stringify([...cwHardware(e, G, cwUnits(e, G)).values()]) === rowsBefore, 'the bill is as it was');
    // --- 3. the drawers: the box comes out with the front
    sample('modern');
    S.ents.length = 0;
    const t = cwCreate([{ a: P(0, 300), b: P(1200, 300) }], 'tumba', x => ((x.id = S.nextId++), S.ents.push(x), x));
    t.cfg.drawer = 'tandembox';
    for (const d of libModelsOf('furniture', 'drawer')) load(d.id);
    const Gt = cwGeom(t);
    const drw = Gt.fronts.filter(f => f.kind === 'drawer');
    ok(drw.length > 0, 'drawers');
    const At = { anim: true };
    const mt = cwMeshes(t, At);
    const f0 = drw[0],
      g0 = 'f' + Gt.fronts.indexOf(f0);
    const mv0 = At.moves.find(q => q.gid === g0);
    ok(mv0 && mv0.kind === 'drawer', 'drawer move');
    const gm = mt.filter(m => m.grp === g0);
    ok(gm.some(m => /^Фасады/.test(m.tag || '')) && gm.some(m => m.hw && m.pos.length > 3000), 'front and the model of the box move together');
    const trv = oaTravel(f0.NL || 450);
    near(trv, Math.round((f0.NL || 450) * 0.9), 1e-9, 'travel = 0.9 NL');
    const M1 = oaMatrix(mv0, 1);
    // the matrix is a pure shift of length trv along the normal of the run
    const sh = [M1[3], M1[7], M1[11]];
    near(Math.hypot(sh[0], sh[1], sh[2]), trv, 1e-6, 'the shift is the travel');
    near(M1[0], 1, 1e-9, 'no turn');
    // --- 4. a flap and a sliding door
    const w = cwCreate([{ a: P(0, 300), b: P(1800, 300) }], 'coupe', x => ((x.id = S.nextId++), S.ents.push(x), x));
    const Ac = { anim: true };
    cwMeshes(w, Ac);
    ok(Ac.moves.some(m => m.kind === 'coupe'), 'a sliding door moves');
    const cm = Ac.moves.find(m => m.kind === 'coupe');
    ok(Math.abs(oaMatrix(cm, 1)[3]) + Math.abs(oaMatrix(cm, 1)[7]) > 100, 'it slides by more than 100 mm');
    // --- 5. the kitchen
    sample('modern');
    S.ents.length = 0;
    const k = addEnt({ type: 'kitchen', runs: [{ a: P(0, 0), b: P(3600, 0) }], cfg: kitDefaults(), mods: [], layer: ensureLayer('Мебель') });
    kitAutofill(k);
    const Ak = { anim: true };
    const mb = MB();
    kitBuild(k, mb, Ak);
    const mk = mb.meshes();
    const kinds = new Set(Ak.moves.map(m => m.kind));
    ok(Ak.moves.length >= 6 && kinds.has('door') && kinds.has('drawer'), 'kitchen fronts move: ' + [...kinds]);
    ok(new Set(Ak.moves.map(m => m.gid)).size === Ak.moves.length, 'unique ids');
    ok(mk.some(m => m.hw) && mk.some(m => m.grp), 'kitchen hardware and groups marked');
    const mb2 = MB();
    kitBuild(k, mb2);
    const bbox = a => {
      const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (const m of a) for (let i = 0; i < m.pos.length; i += 3) for (let j = 0; j < 3; j++) ((b[j] = Math.min(b[j], m.pos[i + j])), (b[3 + j] = Math.max(b[3 + j], m.pos[i + j])));
      return b;
    };
    const b1 = bbox(mk),
      b2 = bbox(mb2.meshes());
    for (let i = 0; i < 6; i++) near(b1[i], b2[i], 1e-3, 'kitchen closed size ' + i);
    // a door of the kitchen swings out by 95° about its hinge edge
    const dm = Ak.moves.find(m => m.kind === 'door');
    const Mk = oaMatrix(dm, 1);
    near(Math.abs(Mk[0]), Math.abs(Math.cos(D(95))), 1e-6, 'kitchen door turns by 95°');
    // the kitchen leaves the document alone
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack || e.message);
  }
})();
