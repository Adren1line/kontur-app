// fw1: the top of a wall. The height of the level holds it (a typed higher value is cut with a message); where a slab over the axis
// (a «Плита потолка» of the level, any slab of the level above) is lower than the top, the wall goes up to the underside — in the
// height `h` that the 3D model, the finishes, the frame and sheets, the openings and the devices on the wall read; a slab over a part
// of the wall steps the top of the 3D model; a finished ceiling is not a slab; a wall through the slab («Второй свет») is free;
// the typed height comes back when the slab goes; an old project opens with the rule in force.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, m, eps = 0.01) => ok(Math.abs(a - b) <= eps, `${m}: ${a} vs ${b}`);
    const reset = () => {
      S.ents.length = 0;
      S.ceil = 2700;
      delete S.x.lv;
      documentState.docVer++;
    };
    const box = (x, y, w, h) => [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)];
    const KN_ID = S.wtypes.find(t => t.kind === 'knauf').id; // a framed plasterboard wall: it has the profiles and sheets
    const wall = (x, y, L, h = 2700, extra = {}) =>
      addEnt({ type: 'wall', a: P(x, y), b: P(x + L, y), th: 100, h, z: 0, wt: KN_ID, layer: 'Стены', ...extra });
    const slab = (z, role, pts) => addEnt({ type: 'slab', pts, th: 200, z, ...(role ? { role } : {}), layer: 'Перекрытия' });

    // 1. the level holds the typed height
    reset();
    const w1 = wall(0, 0, 4000);
    fieldSet(w1, 'h', '5000');
    ok(w1.h === 3000, 'typed 5000 is held at the level height 3000: ' + w1.h);
    fieldSet(w1, 'h', '2600');
    ok(w1.h === 2600 && w1.hu === undefined, 'a lower typed value is taken as it is');
    // a wall raised from the room height keeps the old behaviour: a room 3300 high is not cut to the default level
    S.ceil = 3300;
    const w1b = wall(0, 500, 4000, 3300);
    changed();
    ok(w1b.h === 3300, 'a wall of the room height stays: ' + w1b.h);
    S.ceil = 2700;
    // an old wall higher than the level is cut when the project opens or after any edit
    const w1c = wall(0, 900, 4000, 3600);
    changed();
    ok(w1c.h === 3000 && w1c.hu === 3600, 'a wall of 3600 is cut to the level: ' + w1c.h + '/' + w1c.hu);

    // 2. a slab over the whole wall: the wall goes to its underside; everything that reads the height follows
    reset();
    const wA = wall(0, 0, 4000); // h 2700
    const ref = wall(0, 3000, 4000, 2300); // the same wall drawn 2300 high: the reference of quantities (no slab over it)
    const door = addEnt({ type: 'door', host: wA.id, t: 2000, w: 900, h: 2100, sill: 0, layer: 'Двери' });
    const win = addEnt({ type: 'window', host: wA.id, t: 3300, w: 600, h: 1200, sill: 1000, layer: 'Окна' });
    const door2 = addEnt({ type: 'door', host: ref.id, t: 2000, w: 900, h: 2100, sill: 0, layer: 'Двери' });
    const win2 = addEnt({ type: 'window', host: ref.id, t: 3300, w: 600, h: 1200, sill: 1000, layer: 'Окна' });
    wA.zones = [{ side: 1, k: 'paint', x0: 0, x1: 4000, z0: 0, z1: 2700 }];
    ref.zones = [{ side: 1, k: 'paint', x0: 0, x1: 4000, z0: 0, z1: 2300 }];
    const dev = addEnt({ type: 'dev', kind: 'sock1', p: P(500, 0), rot: 0, z: 2650, host: wA.id, group: 1, layer: 'Электрика' });
    changed();
    ok(wA.h === 2700, 'no slab: the height is as typed');
    const sl = slab(2500, 'ceil', box(-200, -300, 4400, 600)); // underside 2300 over the axis of wA only
    changed();
    ok(wA.h === 2300 && wA.hu === 2700, 'under the ceiling slab the wall is 2300 high: ' + wA.h);
    near(wallSpecArea(wA).A, wallSpecArea(ref).A, 'wall area equals the 2300 reference');
    ok(wallSpecArea(wA).A < 4 * 2.7 - 0.5, 'the area is smaller than at 2700');
    ok(wA.zones[0].z1 === 2300, 'the finish zone follows the top: ' + wA.zones[0].z1);
    near(zonesArea(wA, 1), zonesArea(ref, 1), 'finish zone area (the openings cut out) equals the reference');
    const G = gklWall(wA),
      G2 = gklWall(ref);
    ok(G && G2 && G.psCount === G2.psCount && G.pnCount === G2.pnCount, 'frame profiles equal the reference: ' + (G && G.psCount) + ' vs ' + (G2 && G2.psCount));
    ok(JSON.stringify(G.sides.map(s => s.layers.map(l => l.count))) === JSON.stringify(G2.sides.map(s => s.layers.map(l => l.count))), 'sheets equal the reference');
    ok(devZEff(dev) <= 2300, 'a device on the wall is held under the new top: ' + devZEff(dev));
    // 3D: the model of the wall ends at the underside
    const top3 = o => {
      let hi = -Infinity;
      const walk = (m, oz) => {
        const z0 = oz + ((m.position && m.position.z) || 0);
        const p = m.geometry && m.geometry.attributes && m.geometry.attributes.position;
        if (p && p.array) for (let i = 2; i < p.array.length; i += 3) hi = Math.max(hi, p.array[i] + z0);
        for (const c of m.children || []) walk(c, z0);
      };
      walk(o, 0);
      return hi;
    };
    documentState.docVer++;
    const m3 = XT.wall.build3(wA);
    const t3 = top3(m3);
    ok(Math.abs(t3 - 2300) < 1.5, '3D top of the wall is the underside of the slab: ' + t3);
    ok(XT.wall.k3(wA).length > 0, 'k3');
    // the slab goes: the typed height comes back with the zone
    S.ents.splice(S.ents.indexOf(sl), 1);
    changed();
    ok(wA.h === 2700 && wA.hu === undefined && wA.hc === undefined, 'the typed height returns: ' + wA.h);
    ok(wA.zones[0].z1 === 2700, 'the zone returns with it');
    // a slab moved away
    const sl2 = slab(2500, 'ceil', box(-200, -300, 4400, 600));
    changed();
    ok(wA.h === 2300, 'again under the slab');
    sl2.pts = box(-200, 5000, 4400, 600);
    changed();
    ok(wA.h === 2700, 'the slab moved away: the height is back');
    // a slab above the typed height is not a limit
    sl2.pts = box(-200, -300, 4400, 600);
    sl2.z = 3100; // underside 2900
    changed();
    ok(wA.h === 2700, 'a slab higher than the wall does not touch it');
    // a slab of a «floor» kind (no role, low) does not cut the wall from below
    sl2.z = 0;
    delete sl2.role;
    changed();
    ok(wA.h === 2700, 'a floor slab of the level does not cut the wall');
    // typed above the slab: held there with the message
    sl2.z = 2500;
    sl2.role = 'ceil';
    changed();
    fieldSet(wA, 'h', '2650');
    ok(wA.h === 2300, 'typed 2650 under the slab: held at 2300: ' + wA.h);
    changed();
    ok(wA.h === 2300, 'stays');
    // a finished ceiling is not a slab
    S.ents.splice(S.ents.indexOf(sl2), 1);
    fieldSet(wA, 'h', '2700');
    addEnt({ type: 'ceil', kind: 'gkl', pts: box(-200, -300, 4400, 600), z: 2400, gap: 300, sys: 'П112', layers: 1, sheet: 'ГКЛ', stepB: 1000, stepC: 500, stepH: 900, layer: 'Потолки' });
    addEnt({ type: 'ceil', kind: 'stretch', pts: box(-200, -300, 4400, 600), z: 2500, gap: 300, layer: 'Потолки' });
    changed();
    ok(wA.h === 2700, 'a finished ceiling does not cut the wall: ' + wA.h);

    // a slab drawn along the inner faces of the walls (its edge half a wall from the axis) still holds the wall under it
    reset();
    const wE = wall(0, 0, 4000);
    slab(2500, 'ceil', box(0, 50, 4000, 3000)); // the edge on the inner face (th 100)
    changed();
    ok(wE.h === 2300, 'a slab with its edge on the inner face holds the wall: ' + wE.h);
    reset();
    const wF = wall(0, 0, 4000);
    slab(2500, 'ceil', box(0, 400, 4000, 3000)); // 400 mm away from the axis: not over it
    changed();
    ok(wF.h === 2700, 'a slab beside the wall does not hold it: ' + wF.h);

    // 4. a slab over a part of the wall: the height stays, the model steps down there
    reset();
    const wP = wall(0, 0, 6000);
    slab(2500, 'ceil', box(-200, -300, 3200, 600)); // x −200…3000
    changed();
    ok(wP.h === 2700, 'a part under the slab: the height of the wall is the typed one');
    const runs = wallCapRuns(wP);
    ok(runs.length === 1 && Math.abs(runs[0].x0) < 1 && Math.abs(runs[0].x1 - 3000) <= 100 && runs[0].z === 2300, 'the run under the slab: ' + JSON.stringify(runs));
    const pcs = wallCapSplit(wP, wallPieces(wallInfo(wP), wP.h));
    ok(pcs.some(p => p.x1 <= 3000 && p.z1 === 2300) && pcs.some(p => p.x0 >= 3000 && p.z1 === 2700), 'pieces step: ' + JSON.stringify(pcs.slice(0, 4)));
    documentState.docVer++;
    const t3p = top3(XT.wall.build3(wP));
    ok(Math.abs(t3p - 2700) < 1.5, '3D: the free part rises to 2700: ' + t3p);
    ok(JSON.stringify(XT.wall.k3(wP)) !== JSON.stringify(XT.wall.k3(wall(0, 9000, 6000))), 'k3 sees the slab');

    // 5. the level above: its floor slab is the limit; a «Второй свет» wall goes through it
    reset();
    S.x.lv = {
      list: [
        { id: 1, n: 'Этаж 1', z: 0, h: 3000, top: -80, slab: 200 },
        { id: 2, n: 'Этаж 2', z: 3000, h: 3000, top: -80, slab: 200 }
      ],
      cur: 1,
      ents: { 2: [] },
      nid: 3
    };
    const wL = wall(0, 0, 4000, 3000); // 3000 high: over the underside of the slab above (3000 − 80 − 200 = 2720)
    const wS = wall(0, 2000, 4000, 2700);
    S.x.lv.ents[2].push({ id: 9100, type: 'slab', pts: box(-200, -300, 4400, 3000), th: 200, z: -80, layer: 'Перекрытия' });
    changed();
    ok(wL.h === 2720 && wL.hu === 3000, 'the wall reaches the slab of the level above: ' + wL.h);
    ok(wS.h === 2700, 'a lower wall stays');
    const wT = wall(0, 1000, 4000, 2700);
    S.sel = new Set([wT.id]);
    // the command lifts it to the top of the walls above
    S.x.lv.ents[2].push({ id: 9101, type: 'wall', a: P(0, 5000), b: P(4000, 5000), th: 100, h: 2700, z: 0, wt: 'wt_gb', layer: 'Стены' });
    secondLight([wT]);
    changed();
    ok(wT.h > 3000 && wT.tall === true, 'second light: the wall goes through the slab: ' + wT.h);
    // the slab above goes: the wall is back at the level height
    S.x.lv.ents[2].length = 0;
    changed();
    ok(wL.h === 3000, 'no slab above: the level height (3000): ' + wL.h);

    // 6. an old project: saved with the walls as they were, opened with the rule in force
    reset();
    const wo = wall(0, 0, 4000, 3600);
    const wq = wall(0, 1000, 4000, 2700);
    slab(2500, 'ceil', box(-200, 700, 4400, 600));
    // the project as an old version saved it: the heights as they were drawn (nothing of hu / hc)
    const old = JSON.parse(snapshot());
    for (const e of old.ents) {
      if (e.hu) e.h = e.hu;
      delete e.hu;
      delete e.hc;
    }
    S.ents.length = 0;
    restore(JSON.stringify(old));
    const byId = id => S.ents.find(e => e.id === id);
    ok(byId(wo.id).h === 3000, 'the opened old wall of 3600 is held at the level: ' + byId(wo.id).h);
    ok(byId(wq.id).h === 2300, 'the opened old wall under a ceiling slab is 2300: ' + byId(wq.id).h);
    // the saved copy keeps what was typed: reopened again it is the same, and the slab gone gives it back
    const snapJ = snapshot();
    ok(/"hu":2700/.test(snapJ), 'the typed height is in the saved project: ' + JSON.stringify(byId(wq.id)));
    restore(snapJ);
    ok(byId(wq.id).h === 2300 && byId(wq.id).hu === 2700, 'reopened: the same ' + JSON.stringify({ h: byId(wq.id).h, hu: byId(wq.id).hu, hc: byId(wq.id).hc }));
    S.ents = S.ents.filter(e => e.type !== 'slab');
    changed();
    ok(byId(wq.id).h === 2700, 'the typed height is back after reopening and removing the slab');
    ok(byId(wo.id).h === 3000, 'the cut one stays held by the level');

    reset();
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack || e.message);
  }
}, 0);
