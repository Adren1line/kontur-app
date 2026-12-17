// fr1: the drawer box stands on the runner (a rule of the owner 2026-12-08): the OUTER underside of the box (the sides and the bottom from outside, not the inner bottom) is the top of
// the carriage of the runner (meta.top.drw of Tandem 563) — in every product with drawers (casework: the drawers of the fronts and the inner ones behind a door, the cab module, the
// kitchen) and in every system (TANDEMBOX: the model of the box; LEGRABOX / MERIVOBOX: the graphics of the chipboard bottom and back); the runner is under the box (it stands HW_RUN_UP
// over the bottom of the front), the front covers the box (the top of the box ≥ 3 mm under the top of the front, the box inside the front in width), the gaps between the fronts are
// the given ones (cfg.fg of the casework, 3 mm of the cab module and the kitchen); the drilling of the runner (the screws in the panel) is at the height of the rail plate of the 3D.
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
    for (const t of ['hinge', 'plate', 'runner', 'drawer', 'screw'])
      for (const r of libModelsOf('furniture', t)) {
        const m = built.models.find(x => x.id === r.id);
        if (m) libModelInject(r.id, kmbDecode(ab(m.rawBuf)));
      }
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
    // --- 1. the numbers: the constants are the data of the model (tools/gen-blum.js)
    const rn = hwRunnerModel();
    ok(rn && rn.meta.top, 'the runner record has meta.top');
    near(HW_RUN_TOP, rn.meta.top.drw, 0.05, 'HW_RUN_TOP = the top of the carriage of the model');
    near(HW_RUN_HOLE, rn.meta.holeZ, 0.05, 'HW_RUN_HOLE = the middle of the rail plate of the model');
    near(HW_BOX_UP, HW_RUN_UP + rn.meta.top.drw, 0.05, 'the box over the front bottom = the runner gap + the carriage');
    // the carriage of the model: its lowest point over the runner bottom (to read the bottom of the runner back from the 3D)
    const ref = (() => {
      const a = MB(),
        b = MB(),
        c = MB();
      hwPutRunners(a, b, c, rn, { xa: 0, xb: 400, y0: 0, z0: 0, nl: 450 });
      const car = bb(c.meshes()),
        cab = bb(a.meshes()),
        mid = bb(b.meshes());
      return { carLo: car.lo[2], cabHi: cab.hi[2], midHi: mid.hi[2] };
    })();
    near(ref.cabHi, rn.meta.top.cab, 0.1, 'the rail of the model');
    ok(ref.midHi <= rn.meta.top.drw + 1e-6, 'the middle rail is lower than the carriage');
    // --- 2. one product → the drawers with their meshes
    const BOX = /TANDEMBOX|^Дно ящика|^Задняя стенка ящика|^Ящики$|^Ящик \(/;
    const RUN = /Tandem 563/;
    /** The drawers of the meshes of an animated build: [{ gid, car, mid, box, front }]. */
    const drawers = (ms, moves) =>
      moves
        .filter(m => m.kind === 'drawer')
        .map(m => {
          const g = ms.filter(q => q.grp === m.gid);
          return {
            gid: m.gid,
            car: g.filter(q => RUN.test(q.tag || '') && /кареточная/.test(q.tag)),
            mid: ms.filter(q => q.grp === m.gid + 'M' && /средняя/.test(q.tag || '')),
            box: g.filter(q => BOX.test(q.tag || '')),
            front: g.filter(q => !q.hw && !RUN.test(q.tag || '') && !BOX.test(q.tag || '') && !/Ручк|Конфирмат|Заглушка/.test(q.tag || ''))
          };
        });
    let nChecked = 0;
    /** The rules for one drawer; `z0` / `z1` — the front of the drawer by the data (not by the meshes); returns the bottom of the runner. */
    const check = (d, f, what) => {
      ok(d.car.length && d.box.length && d.front.length, what + ': the carriage, the box and the front are in the group ' + d.gid);
      const base = bb(d.car).lo[2] - ref.carLo; // the bottom of the runner
      near(base, f.z0 + HW_RUN_UP, 0.5, what + ': the runner stands on the gap HW_RUN_UP over the bottom of the front');
      // the outer underside of the box = the top of the carriage (over the bottom of the runner: meta.top.drw)
      const B = bb(d.box);
      near(B.lo[2], base + rn.meta.top.drw, 0.5, what + ': the underside of the box = the top of the carriage');
      // the runner is under the box: the carriage and the middle rail do not rise above the underside of the box (the rear hook goes into the back wall: it is not counted)
      if (d.mid.length) ok(bb(d.mid).hi[2] <= B.lo[2] + 0.5, what + ': the middle rail under the box');
      const F = bb(d.front);
      near(F.lo[2], f.z0, 0.6, what + ': the front by the data');
      ok(B.hi[2] <= F.hi[2] - 3 + 0.01, what + `: the box ${B.hi[2].toFixed(1)} is ≥ 3 mm under the top of the front ${F.hi[2].toFixed(1)}`);
      ok(B.lo[2] >= F.lo[2] + 0.5, what + ': the box is over the bottom of the front');
      ok(B.lo[0] >= F.lo[0] - 0.01 && B.hi[0] <= F.hi[0] + 0.01, what + ': the box is inside the front in width');
      nChecked++;
      return base;
    };
    // casework: the fronts of the drawers (z0 / z1 of G.fronts, gid 'f' + index) and the inner ones (G.items, gid 'i' + index)
    const mk = (kind, b, cfg, zones) => {
      const e = cwCreate([{ a: P(0, 300), b: P(b, 300) }], kind, x => ((x.id = S.nextId++), S.ents.push(x), x));
      Object.assign(e.cfg, cfg || {});
      if (zones) e.secs[0].zones = zones;
      return e;
    };
    window.__legacySample = false;
    sample('modern');
    const drillZ = (W, G) => {
      const z = [];
      for (const [, list] of drBores(W, [0, G.yB, 0])) for (const b of list) if (b.k === 'run') z.push(b.p[2]);
      return z;
    };
    for (const sys of ['tandembox', 'legrabox', 'merivobox']) {
      for (const fg of [3, 5]) {
        S.ents.length = 0;
        const e = mk('tumba', 1200, { drawer: sys, fg });
        const G = cwGeom(e),
          A = { anim: true };
        const ms = cwMeshes(e, A);
        const ds = drawers(ms, A.moves);
        ok(ds.length >= 3, sys + ': drawers ' + ds.length);
        for (const d of ds) {
          const f = G.fronts[+d.gid.slice(1)];
          ok(f && f.kind === 'drawer', 'the drawer front of ' + d.gid);
          check(d, f, `casework ${sys} fg ${fg} ${d.gid}`);
        }
        // the gaps between the fronts of one column are the given ones
        const fr = G.fronts.filter(f => f.kind === 'drawer' && f.x0 === G.fronts.find(q => q.kind === 'drawer').x0).sort((a, b) => a.z0 - b.z0);
        ok(fr.length >= 2, 'a column of drawers ' + fr.length);
        for (let i = 1; i < fr.length; i++) near(fr[i].z0 - fr[i - 1].z1, fg, 0.01, `casework ${sys}: the gap between the fronts ${fg}`);
        // the drilling of the runner: at the height of the rail plate of the 3D (the middle of the plate)
        const U = cwUnits(e, G),
          dz = [];
        for (const { W } of cwDrill(e, U).groups) dz.push(...drillZ(W, G));
        for (const f of fr) {
          ok(dz.some(z => Math.abs(z - (f.z0 + HW_RUN_UP + rn.meta.holeZ)) < 0.06), `casework ${sys}: the screws of the runner of the drawer z0 ${f.z0}`);
        }
      }
    }
    // the inner drawers behind a door (a wardrobe section)
    for (const sys of ['tandembox', 'legrabox']) {
      S.ents.length = 0;
      const e = mk('shkaf', 1200, { drawer: sys }, [{ k: 'drawers', n: 3, h: 0 }]);
      const G = cwGeom(e),
        A = { anim: true };
      const ms = cwMeshes(e, A);
      const ds = drawers(ms, A.moves.filter(m => m.inner));
      ok(ds.length === 3, 'inner drawers ' + ds.length);
      const items = G.items.filter(i => i.kind === 'idrawer');
      // the front of the inner drawer is a part of the carcass (not in the group): its height is by the data
      for (const d of ds) {
        const it = items[+d.gid.slice(1) - G.items.indexOf(items[0])];
        ok(it, 'the item of ' + d.gid);
        ok(d.car.length && d.box.length, 'inner ' + sys + ' ' + d.gid + ': the carriage and the box');
        const base = bb(d.car).lo[2] - ref.carLo,
          B = bb(d.box);
        near(base, it.z0 + HW_RUN_UP, 0.5, `inner ${sys} ${d.gid}: the runner over the bottom of the front`);
        near(B.lo[2], base + rn.meta.top.drw, 0.5, `inner ${sys} ${d.gid}: the underside of the box = the top of the carriage`);
        ok(B.hi[2] <= it.z1 - 3 + 0.01, `inner ${sys} ${d.gid}: the box ${B.hi[2].toFixed(1)} under the top of the front ${it.z1}`);
        if (d.mid.length) ok(bb(d.mid).hi[2] <= B.lo[2] + 0.5, 'inner: the middle rail under the box');
        nChecked++;
      }
      const U = cwUnits(e, G),
        dz = [];
      for (const { W } of cwDrill(e, U).groups) dz.push(...drillZ(W, G));
      for (const it of items) ok(dz.some(z => Math.abs(z - (it.z0 + HW_RUN_UP + rn.meta.holeZ)) < 0.06), `inner ${sys}: the screws of the runner z0 ${it.z0}`);
    }
    // --- 3. the cab module
    for (const sys of ['tandembox', 'legrabox', 'merivobox']) {
      const c = { ...cbDefaults('commode'), drawer: sys };
      const R = cabParts(c);
      const A = { anim: true, xf: (x, y, z) => [x, y, z], moves: [], extra: [] };
      const mb = MB();
      cabBuild(c, mb, R, A);
      const ms = mb.meshes();
      const ds = drawers(ms, A.moves);
      ok(ds.length >= 3, 'cab ' + sys + ' drawers ' + ds.length);
      const fr = R.fronts.filter(f => f.kind === 'drawer').sort((a, b) => a.z0 - b.z0);
      ok(fr.length === ds.length, 'cab: fronts ' + fr.length + ' = moves ' + ds.length);
      for (let i = 1; i < fr.length; i++) near(fr[i].z0 - fr[i - 1].z1, 3, 0.01, 'cab: the gap between the fronts 3 mm');
      ds.forEach(d => {
        const z0s = ms.filter(q => q.grp === d.gid && !q.hw && !BOX.test(q.tag || '') && !RUN.test(q.tag || '')),
          Z = bb(z0s).lo[2];
        const f = fr.find(q => Math.abs(q.z0 - Z) < 0.6);
        ok(f, 'cab: the front of ' + d.gid);
        check(d, f, `cab ${sys} ${d.gid}`);
      });
      const W = R.parts.filter(p => p.box).map(p => ({ ...p }));
      const dz = [...dr3Drill(W, { join: 'conf' }, [0, 0, 0]).values()].flat().filter(b => b.k === 'run').map(b => b.p[2]);
      for (const f of fr) ok(dz.some(z => Math.abs(z - (f.z0 + HW_RUN_UP + rn.meta.holeZ)) < 0.06), `cab ${sys}: the screws of the runner z0 ${f.z0}`);
    }
    // --- 4. the kitchen (the model box when the front is high enough, otherwise the grey box of the animation with the height the front allows)
    S.ents.length = 0;
    const k = addEnt({ type: 'kitchen', runs: [{ a: P(0, 0), b: P(3600, 0) }], cfg: kitDefaults(), mods: [], layer: ensureLayer('Мебель') });
    kitAutofill(k);
    const Ak = { anim: true },
      mbk = MB();
    kitBuild(k, mbk, Ak);
    const kms = mbk.meshes(),
      kd = drawers(kms, Ak.moves);
    ok(kd.length >= 4, 'kitchen drawers ' + kd.length);
    let low = 0;
    for (const d of kd) {
      if (!d.box.length) continue;
      const F = bb(d.front);
      if (!d.box.length || !d.car.length) continue;
      check(d, { z0: F.lo[2] }, 'kitchen ' + d.gid);
      if (!d.box.some(q => /TANDEMBOX/.test(q.tag || ''))) low++;
    }
    ok(low <= 4, 'the low fronts only keep the grey box: ' + low);
    for (const it of kitLayout(k).items) {
      const dr = kitFrontsOf(k, it).filter(f => f.kind === 'drawer').sort((a, b) => a.z0 - b.z0);
      for (let i = 1; i < dr.length; i++) near(dr[i].z0 - dr[i - 1].z1, 3, 0.01, 'kitchen: the gap between the fronts 3 mm');
    }
    ok(nChecked >= 40, 'checked drawers: ' + nChecked);
    // --- 5. a low front: the model box does not fit (hwBoxFits), the box of the graphics takes the height the front allows
    ok(hwBoxFits(rn && hwDrawerModel(450), 140) && !hwBoxFits(hwDrawerModel(450), 120), 'the model box (94,2 mm) needs a front of ' + (HW_BOX_UP + 94.2 + HW_BOX_GAP) + ' mm');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack || e.message);
  }
})();
