setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sceneState.raw = true;
    S.ceil = 2700;
    S.vent = defaultVent();
    const lay = ensureLayer('Вентиляция');
    const ac = addEnt({ type: 'ac', kind: 'duct', cap: 3.5, p: P(2000, 3000), rot: 0, z: null, drain: 'pump', route: [], name: 'К1', layer: lay });
    const pl = addEnt({ type: 'hvu', kind: 'plen', p: P(2000, 800), rot: 0, L: 1000, W: 150, H: 250, n: 2, d: 125, conn: 'top', slots: 2, sw: 30, flow: 200, sys: 'П1', layer: lay });
    const sup = acSpigots(ac).find(q => q.role === 'sup'),
      top = hvSpigots(pl)[0];
    // the spigot is found by its whole tube, not only by its very end
    ok(spigotAt(P(sup.p[0] + 30, sup.p[1] + 60)) && spigotAt(P(sup.p[0] + 30, sup.p[1] + 60)).n === sup.n, 'spigot by its body');
    ok(spigotAt(P(top.p[0] + 50, top.p[1] + 40)).n === top.n, 'top spigot near its circle');
    ok(!spigotAt(P(5000, 5000)), 'nothing far away');
    // from a side spigot to a top spigot: over its end, then straight down into it
    const c = mkDuct();
    c.onPoint(P(sup.p[0] + 30, sup.p[1] + 60));
    c.onPoint(P(sup.p[0], 1600));
    ok(c.onPoint(P(top.p[0] + 50, top.p[1] + 40)) === 'end', 'ends on the spigot');
    const d = S.ents[S.ents.length - 1];
    const n = d.pts.length;
    ok(d.pts[0].z === Math.round(sup.p[2]) && d.pts[n - 1].z === Math.round(top.p[2]), 'ends at the spigot heights');
    ok(Math.hypot(d.pts[n - 1].x - d.pts[n - 2].x, d.pts[n - 1].y - d.pts[n - 2].y) < 2 && d.pts[n - 2].z > d.pts[n - 1].z + 100, 'comes down vertically from above: ' + JSON.stringify(d.pts.map(p => [p.x, p.y, p.z])));
    ok(Math.abs(d.pts[n - 1].x - top.p[0]) < 0.5 && Math.abs(d.pts[n - 1].y - top.p[1]) < 0.5, 'exactly on the spigot');
    ok(build3(d).raw.length, 'builds');
    drawDuct(d, '#fff', {});
    // from a top spigot: straight up first
    const top2 = hvSpigots(pl)[1];
    const c2 = mkDuct();
    c2.onPoint(P(top2.p[0], top2.p[1]));
    c2.onPoint(P(4000, 800));
    // a change of height in the run: a vertical step at the last point
    c2.onInput('в');
    c2.onValue(1200);
    c2.onPoint(P(5000, 800));
    c2.onEnter();
    const d2 = S.ents[S.ents.length - 1];
    const zs = d2.pts.map(p => p.z);
    ok(zs[0] === Math.round(top2.p[2]) && zs[1] > zs[0] + 100, 'up out of the top spigot: ' + zs);
    ok(Math.hypot(d2.pts[1].x - d2.pts[0].x, d2.pts[1].y - d2.pts[0].y) < 2, 'the riser is vertical');
    ok(zs[zs.length - 1] === 1200 && zs.filter(z => z === 1200).length === 2, 'drop to 1200 and on: ' + zs);
    ok(ductLen3(d2) > 3000 + (zs[1] - 1200) - 5, 'the length counts the vertical parts');
    ok(d2.pts.every((p, i) => !i || Math.hypot(p.x - d2.pts[i - 1].x, p.y - d2.pts[i - 1].y) > 0.5), 'no coincident points on the plan');
    ok(build3(d2).raw.length, 'builds 2');
    // a flat run keeps no per-point heights
    const c3 = mkDuct();
    c3.onPoint(P(0, 5000));
    c3.onPoint(P(2000, 5000));
    c3.onEnter();
    ok(S.ents[S.ents.length - 1].pts.every(p => p.z == null), 'flat duct as before');
    // an air handling unit standing vertically: four spigots up
    const ahu = addEnt({ type: 'hvu', kind: 'ahu', model: 'komf-r700f', vert: '1', flow: 535, sysS: 'П1', sysE: 'В1', p: P(7000, 1200), rot: 0, layer: lay });
    const as = hvSpigots(ahu);
    ok(as.length === 4 && as.every(q => q.dir[2] === 1), 'spigots up');
    ok(hvDim(ahu)[2] === 1240 && Math.abs(as[0].p[2] - (hvZ(ahu) + 1240 + 90)) < 1, 'stands on its short side');
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) ok(Math.hypot(as[i].p[0] - as[j].p[0], as[i].p[1] - as[j].p[1]) >= as[i].d, 'spigots do not overlap');
    ok(XT.hvu.build3(ahu).raw.length, 'builds the unit');
    XT.hvu.draw(ahu, '#fff', {}, false);
    XT.hvu.panel(ahu);
    ahu.vert = '0';
    ok(hvSpigots(ahu).every(q => q.dir[2] === 0), 'horizontal again');
    ok(ahuVert({ kind: 'ahu', model: 'komf-r450v' }) && !ahuVert({ kind: 'ahu', model: 'komf-r700f' }), 'V models stand by default');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 0);
