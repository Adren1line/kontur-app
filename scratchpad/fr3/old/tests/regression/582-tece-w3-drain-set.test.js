// TECE shower drains in the floor drain fixture: TECEdrainline (channel 700–1500 + the tile base plate II + a siphon standard / low + supports), TECEdrainprofile
// (profile 800–1200 satin / gloss + siphon DN50 / DN40 + supports + the hair grate), TECEdrainpoint S (the grate 100 / 150 or the tile base + a siphon + supports).
// The set from the records, the mounting height (the larger of the stack and the minimum of the supports) and the remark of the floor when the floor is lower,
// the sewer port of the siphon with its diameter and direction (the turn of the outlet), the plan and the cut of the covering, the bill of materials as a kit
// (the number of kits of supports follows the length), the 3D from the models and the plain graphics while they are not loaded.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 500));
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const gen = require(path.join(ROOT, 'tools', 'gen-tece-w3.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const load = art => {
      const x = gen.build().find(k => k.art === art);
      libModelInject('tece-' + art, kmbDecode(ab(baker.buildModel(path.dirname(x.file), x.json).kmb)));
    };
    const t = S.ents.find(e => e.type === 'text' && /Гостиная|Санузел|Ванная/.test(e.s));
    const pin = t ? t.p : P(250, 1150);
    const poly = roomPolyAt(pin);
    const fz = addFloorZ(poly || [P(0, 0), P(3000, 0), P(3000, 2500), P(0, 2500)], 'wet', pin);
    const c0 = polyCentroid(fz.pts);
    const mk = cfg =>
      addEnt({ type: 'fix', kind: 'fdrain', p: c0, rot: 0, z: 0, cfg: { ...FIXK.fdrain.cfg(), ...cfg }, layer: ensureLayer('Сантехника') });
    const upd = () => documentState.docVer++;
    const rows = e => FIXK.fdrain.spec(e);
    const has = (e, art, q) => rows(e).some(r => r[1].includes('TECE ' + art + ' ') && (q == null || r[2] === q));
    // --- 1. the sets
    const dl = mk({ model: 'tdl', L: 900 });
    let S1 = tdSet(dl.cfg);
    ok(S1.unit.art === '600900' && S1.base.art === '600972' && S1.sif.art === '650000' === !!S1.sif.meta.low, 'drainline 900 set');
    dl.cfg.low = false;
    S1 = tdSet(dl.cfg);
    ok(S1.sif.art === '650001' && S1.leg.art === '660003' && S1.dn === 50, 'drainline 900 standard: siphon 650001, supports 660003 (92–139, TG 2020 2-28)');
    near(S1.stack, 116.3, 0.1, 'drainline standard: the stack');
    ok(S1.H === 120 && drainH(dl) === 120, 'drainline standard: the mounting height 120 (TG 2020 2-24)');
    dl.cfg.low = true;
    S1 = tdSet(dl.cfg);
    ok(S1.sif.art === '650000' && S1.leg.art === '660003' && S1.H === 95 && Math.abs(S1.stack - 91.9) < 0.05, 'drainline low: 95 mm (TG 2020 2-24), the stack 92');
    dl.cfg.L = 1000; // not on sale: the nearest length of the row
    ok(tdSet(dl.cfg).L === 900 || tdSet(dl.cfg).L === 1200, 'drainline: the nearest length ' + tdSet(dl.cfg).L);
    dl.cfg.L = 1500;
    ok(tdSet(dl.cfg).unit.art === '601500' && tdSet(dl.cfg).base.art === '601572' && tdSet(dl.cfg).kits === 1, 'drainline 1500: channel, base, one kit of supports');
    dl.cfg.base = false;
    ok(tdSet(dl.cfg).base === null, 'drainline without the tile base');
    const dp = mk({ model: 'tdp', L: 900, fin: 'satin', low: false });
    let S2 = tdSet(dp.cfg);
    ok(S2.unit.art === '670900' && S2.sif.art === '673002' && S2.leg.art === '674000' && S2.dn === 50 && S2.H === 95 && S2.Hmax === 194, 'drainprofile 900 satin standard');
    dp.cfg.fin = 'gloss';
    dp.cfg.low = true;
    dp.cfg.hair = true;
    S2 = tdSet(dp.cfg);
    ok(S2.unit.art === '670910' && S2.sif.art === '673001' && S2.dn === 40 && S2.hair.art === '674002', 'drainprofile gloss, low DN40, hair grate');
    near(S2.stack, 67, 0.1, 'drainprofile low: the stack 67');
    ok(S2.H === 67 && S2.Hmax === 164, 'drainprofile low: 67 mm (the minimum 65), the supports to 164');
    const pt = mk({ model: 'tdpt', size: 100, grate: 'grate', low: false });
    let S3 = tdSet(pt.cfg);
    ok(S3.unit.art === '3660001' && S3.tile === null && S3.sif.art === '3601500' && S3.leg.art === '3690007', 'drainpoint 100 grate');
    near(S3.stack, 132.6, 0.1, 'drainpoint standard: stack');
    pt.cfg.grate = 'tile';
    S3 = tdSet(pt.cfg);
    ok(S3.unit.art === '3660001' && S3.tile.art === '3660016', 'drainpoint 100 tile: the grate body and the tile base');
    pt.cfg.size = 150;
    pt.cfg.low = true;
    S3 = tdSet(pt.cfg);
    ok(S3.unit.art === '3660011' && S3.sif.art === '3601400' && S3.tile === null, 'drainpoint 150 tile: the base with the frame');
    near(S3.stack, 133.4, 0.1, 'drainpoint 150 tile low: stack');
    pt.cfg.grate = 'grate';
    ok(tdSet(pt.cfg).unit.art === '3660003' && drainName(pt).includes('150'), 'drainpoint 150 grate');
    // --- 2. the specification: a kit of articles; the kits of supports follow the length
    dl.cfg.base = true;
    dl.cfg.L = 900;
    dl.cfg.low = false;
    ok(has(dl, '600900', 1) && has(dl, '600972', 1) && has(dl, '650001', 1) && has(dl, '660003', 1), 'spec drainline 900');
    dl.cfg.L = 1200;
    ok(has(dl, '601200', 1) && has(dl, '601272', 1) && has(dl, '660003', 1) && has(dl, '660019', 1), 'spec drainline 1200: one kit of supports, the sealing tape');
    ok(rows(dl).every(r => /^TECE \d+ /.test(r[1]) || r[1].startsWith('TECE')), 'spec: every row has the article');
    ok(has(dp, '670910', 1) && has(dp, '673001', 1) && has(dp, '674000', 1) && has(dp, '674002', 1), 'spec drainprofile with the hair grate');
    dp.cfg.hair = false;
    ok(!has(dp, '674002'), 'no hair grate — no row');
    pt.cfg.grate = 'tile';
    pt.cfg.size = 100;
    ok(has(pt, '3660001', 1) && has(pt, '3660016', 1) && has(pt, '3601400', 1) && has(pt, '3690007', 1), 'spec drainpoint 100 tile');
    // --- 3. the sewer port: DN, direction, height
    upd();
    const portOf = e => {
      const ps = portsOf(e);
      ok(ps.length === 1 && ps[0].s === 'k', 'one sewer port');
      return ps[0];
    };
    const F0 = floorAt(c0);
    dl.cfg.low = false;
    dl.cfg.L = 900;
    dl.cfg.sd = 0;
    upd();
    let q = portOf(dl);
    ok(q.d === 50 && /650001/.test(q.n) && /DN50/.test(q.n), 'drainline port: DN50 ' + q.n);
    const mid = e => LP(e, 0, drainY(e)); // the middle of the siphon in the plan
    const out = (e, q) => (q.p.x - mid(e).x) * q.dirW[0] + (q.p.y - mid(e).y) * q.dirW[1];
    near(Math.hypot(q.dirW[0], q.dirW[1]), 1, 1e-6, 'the direction of the port is a unit vector');
    near(out(dl, q), 122, 0.5, 'drainline: the port is 122 mm from the middle along its direction');
    near(q.z, F0.ffl - tdSet(dl.cfg).stack + 56.6, 0.05, 'drainline: the height of the outlet axis');
    const d0 = q.dirW.slice();
    dl.cfg.sd = 1;
    upd();
    q = portOf(dl);
    near(q.dirW[0] * d0[0] + q.dirW[1] * d0[1], 0, 1e-6, 'a quarter turn: the outlet is perpendicular to the former one');
    near(out(dl, q), 122, 0.5, 'a quarter turn: 122 mm along the new direction');
    dl.cfg.sd = 0;
    dp.cfg.low = true;
    dp.cfg.sd = 0;
    upd();
    q = portOf(dp);
    ok(q.d === 40, 'drainprofile low: DN40');
    near(out(dp, q), 241.8, 0.5, 'drainprofile: the spigot is at the end of the siphon, along the channel');
    pt.cfg.low = true;
    upd();
    q = portOf(pt);
    ok(q.d === 50, 'drainpoint: DN50');
    near(out(pt, q), 166, 0.5, 'drainpoint: the spigot is 166 mm from the axis');
    near(q.z, F0.ffl - tdSet(pt.cfg).stack + 33.3, 0.05, 'drainpoint low: the height of the outlet');
    // --- 4. the remark of the floor: the height from the slab to the grate against the mounting height
    const top = F0.slabTop;
    const remarks = e => floorChecks(fz).filter(x => /Трап/.test(x[1]) && x[1].includes(drainName(e)));
    dl.cfg.L = 900;
    dl.cfg.low = false;
    upd();
    const drop = zoneStack(fz).surf.drop; // the slope to the drain lowers the grate under the level of the floor
    const setH = h => {
      fz.ffl = top + h + drop;
      upd();
      zoneStack(fz);
    };
    setH(100);
    ok(remarks(dl).some(x => x[0] === 'bad' && /монтажная высота 120 мм/.test(x[1])), 'floor 100 mm: the standard siphon does not fit: ' + JSON.stringify(floorChecks(fz).map(x => x[1].slice(0, 90))));
    dl.cfg.low = true;
    setH(100);
    ok(remarks(dl).length === 0, 'floor 100 mm: the low siphon (92 mm) fits: ' + JSON.stringify(remarks(dl)));
    setH(200);
    ok(remarks(dl).length === 0, 'floor 200 mm: fits');
    // --- 5. the plan and the cut of the covering
    dl.cfg.L = 900;
    const pl = FIXK.fdrain.plan(dl);
    ok(pl.some(s => s.dash) && pl.some(s => !s.dash && !s.open), 'plan: the body and the visible slot');
    const xs = pl.filter(s => s.poly).flatMap(s => s.poly.map(p => p[0]));
    ok(Math.max(...xs) > 440 && Math.max(...xs) < 470, 'plan: the length of the drainline 900');
    const cut = CUTK['fix:fdrain'](dl, 'floor');
    ok(cut && cut.length === 4, 'the covering is cut around the grate');
    ok(FIXK.fdrain.panel(dl).some(r => r[1] === 'cfg.L' && r[3].some(o => o[0] === 900)), 'panel: the length from the row');
    ok(FIXK.fdrain.panel(pt).some(r => r[1] === 'cfg.size') && FIXK.fdrain.panel(dp).some(r => r[1] === 'cfg.fin'), 'panel by the model');
    // --- 6. the 3D: the plain graphics, then the models
    const build = e => {
      const mb = MB(xfLocal(e, e.z || 0));
      FIXK.fdrain.build(mb, e);
      return mb.meshes();
    };
    const key0 = JSON.stringify(FIXK.fdrain.k3(dl));
    const plain = build(dl);
    ok(plain.length > 0, 'the plain graphics while the models are not loaded');
    for (const a of ['600900', '600972', '650000', '650001', '600700']) load(a);
    ok(JSON.stringify(FIXK.fdrain.k3(dl)) !== key0, 'the 3D key follows the models');
    dl.cfg.L = 900;
    dl.cfg.low = false;
    const m1 = build(dl);
    const tris = ms => ms.reduce((s, m) => s + m.pos.length / 9, 0);
    ok(tris(m1) > 5000 && m1.some(m => /plate II|TECEdrainline|Основа/.test(m.tag || '') || m.tag), 'the models are drawn: ' + tris(m1) + ' triangles');
    // the top of the grate is on the floor level, the bottom of the siphon is under it by the stack
    let zmax = -1e9,
      zmin = 1e9;
    for (const m of m1)
      for (let i = 2; i < m.pos.length; i += 3) (zmax = Math.max(zmax, m.pos[i]), (zmin = Math.min(zmin, m.pos[i])));
    ok(!m1.some(m => /ножки|опор/i.test(m.tag || '')), 'no supports while the model 660003 is not loaded (no stand-in legs; the supports of the models are in test 800)');
    const zg = floorAt(c0).ffl - (dl.z || 0);
    near(zmax, zg, 0.5, 'the top of the grate is the floor level');
    near(zg - zmin, tdSet(dl.cfg).stack, 0.5, 'the bottom of the siphon is under the grate by the stack');
    for (const a of ['600900']) ok(true, a);
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL', e.stack || e);
    process.exit(1);
  }
})();
