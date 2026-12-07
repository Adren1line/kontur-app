// ft5: TIP-ON works as the owner describes (tools/gen-blum.js, furniture/hw-models.js hwPutTipOn / hwTipOnPose, casework.js, cabinets.js):
// the model 956A1004 is split into the housing (stays in the adapter), the plunger (part `plunger`, the stroke 38 mm = its length in the file) and the catch
// plate (on the door); closed — the plunger is pressed in (meta.tipIn = tipY + stroke) and its tip touches the plate; the pose by time: first the plunger
// comes out by the stroke and pushes the door out by the angle of that stroke, then the door turns on its hinges; the plunger stays out when open and
// is pressed in at the end of the closing; the plate rides with the door (its group); a project without cfg.tip keeps its meshes; the bill does not change.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const D = a => (a * Math.PI) / 180;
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
    // --- 1. the model: parts and the stroke
    const U = libModelsOf('furniture', 'tipon').find(m => m.art === '956A1004');
    ok(U, 'record 956A1004');
    ok(
      U.meta.stroke === 38 && near(U.meta.tipIn - U.meta.tipY, 38, 1e-9, 'stroke = tipIn - tipY') === undefined,
      'stroke 38'
    );
    load(U.id);
    load('blum-956a1201');
    const um = libModel(U.id);
    ok(um.parts.plunger && um.parts.plate && um.parts.body, 'parts body / plunger / plate: ' + Object.keys(um.parts));
    // --- 2. the pose by time
    const P0 = hwTipOnPose(600, D(95));
    ok(P0, 'pose');
    near(P0(0).a, 0, 1e-12, 'u=0 closed');
    near(P0(0).e, 0, 1e-12, 'u=0 pressed in');
    const p1 = P0(0.18);
    near(p1.e, 1, 1e-9, 'plunger out at 18 %');
    near(600 * Math.sin(p1.a), 38, 0.01, 'the door edge moved by the stroke');
    ok(P0(0.5).e === 1 && P0(0.5).a > p1.a && P0(1).a > P0(0.5).a, 'then the door turns on, the plunger stays out');
    near(P0(1).a, D(95), 1e-12, 'open angle');
    ok(P0(0.09).e > 0 && P0(0.09).e < 1 && P0(0.09).a < p1.a, 'in the first 18 % the plunger comes out gradually');
    // a door up to 1300 mm: the push-out path of the catalogue is 17 mm (p. 192), the plunger comes out by 17 of its 38 mm
    const Ps = hwTipOnPose(450, D(95), 1000);
    near(450 * Math.sin(Ps(0.18).a), 17, 0.01, 'a low door: the edge moves by 17 mm');
    near(Ps(0.18).e, 17 / 38, 1e-9, 'a low door: 17 of 38 mm of the travel');
    // --- 3. the cabinet without handles (casework): closed, in motion, open
    sample('villa');
    S.ents.length = 0;
    const e = cwCreate([{ a: P(0, 300), b: P(900, 300) }], 'wallcab', x => ((x.id = S.nextId++), S.ents.push(x), x));
    const G0 = cwGeom(e);
    for (const id of new Set(G0.fronts.filter(f => f.kind === 'door').map(f => hwHingePick(cwOverlay(f)).hinge.id)))
      load(id);
    const rowsOld = JSON.stringify([...cwHardware(e, G0, cwUnits(e, G0)).values()]);
    const meshesOld = cwMeshes(e).length;
    const cfg0 = { handle: e.cfg.handle, tip: e.cfg.tip, showOpen: e.cfg.showOpen };
    Object.assign(e.cfg, { handle: 'push', tip: 'adapter' });
    const G = cwGeom(e);
    const door = G.fronts.find(f => f.kind === 'door');
    ok(door, 'door');
    const A = { anim: true };
    const ms = cwMeshes(e, A);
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
    const by = (a, re) => a.filter(m => re.test(m.tag || ''));
    const plate = by(ms, /пластина на саморезы/),
      plunger = by(ms, /толкатель \(шток\)/),
      housing = by(ms, /TIP-ON 956A длинный|956A1004 TIP-ON/);
    ok(
      plate.length && plunger.length && housing.length,
      `closed: plate ${plate.length}, plunger ${plunger.length}, housing ${housing.length}`
    );
    ok(
      plate.every(m => m.grp && m.hw),
      'the plate rides with the door (group) and is hardware'
    );
    ok(
      plunger.every(m => m.hw),
      'the plunger is hardware (stays solid in the x-ray)'
    );
    ok(
      housing.every(m => !m.grp && m.hw),
      'the housing stands on the carcass'
    );
    const bp = bb(plate),
      bu = bb(plunger),
      bh = bb(housing);
    // the axis towards the door: from the housing to the plate
    const ax = [0, 1, 2].reduce((m, k) => (Math.abs(bp.lo[k] - bh.lo[k]) > Math.abs(bp.lo[m] - bh.lo[m]) ? k : m), 0);
    const sgn = bp.lo[ax] > bh.lo[ax] ? 1 : -1;
    const f = b => (sgn > 0 ? b.hi[ax] : -b.lo[ax]); // the front end along the axis towards the door
    const g = b => (sgn > 0 ? b.lo[ax] : -b.hi[ax]); // the rear end
    near(f(bu), sgn > 0 ? bp.lo[ax] : -bp.hi[ax], 0.2, 'closed: the tip of the plunger touches the plate');
    ok(
      f(bu) <= f(bh) + 1.2 && g(bu) >= g(bh) - 0.1,
      'closed: the plunger is inside the housing (front end ≤ housing front + 1 mm)'
    );
    // opened: the plunger is out by the stroke
    const mv = A.moves.find(m => m.gid === 'f' + G.fronts.indexOf(door)) || A.moves.find(m => m.kind === 'door');
    ok(mv && mv.links, 'move of the door with the links');
    ok(
      mv.links.step(0) === 0 && mv.links.step(0.05) !== 0 && mv.links.step(1) !== mv.links.step(0.18),
      'keys of the links'
    );
    const bOut = bb(mv.links.build(1).filter(m => /толкатель \(шток\)/.test(m.tag || '')));
    const pushPath = door.z1 - door.z0 > 1300 ? 38 : 17;
    near(
      f(bOut) - f(bu),
      pushPath,
      0.05,
      'open: the plunger is out by the push-out path of the catalogue (' + pushPath + ' mm)'
    );
    const bMid = bb(mv.links.build(0.18).filter(m => /толкатель \(шток\)/.test(m.tag || '')));
    near(f(bMid), f(bOut), 0.05, 'at 18 % the plunger is already out');
    // the door at 18 %: the pusher side moved by the stroke, at the end the door equals the pose of the hinge by hwDoorMotion
    const M = oaMatrix(mv, 0.18);
    ok(!oaIsId(M), 'the door moved');
    ok(oaIsId(oaMatrix(mv, 0)), 'closed: identity');
    // --- 4. the old picture and the bill
    Object.assign(e.cfg, cfg0);
    ok(cwMeshes(e).length === meshesOld, 'without TIP-ON the meshes are as before');
    ok(JSON.stringify([...cwHardware(e, cwGeom(e), cwUnits(e, cwGeom(e))).values()]) === rowsOld, 'the bill as before');
    // static open picture of a TIP-ON door: the plunger is out
    Object.assign(e.cfg, { handle: 'push', tip: 'adapter', showOpen: 1 });
    const mo = cwMeshes(e);
    const bo = bb(by(mo, /толкатель \(шток\)/)),
      bho = bb(by(mo, /TIP-ON 956A длинный|956A1004 TIP-ON/));
    ok(
      Math.abs(Math.max(bo.hi[ax] - bho.hi[ax], bho.lo[ax] - bo.lo[ax])) > 30,
      'static open picture: the plunger is out'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.message);
  }
})();
