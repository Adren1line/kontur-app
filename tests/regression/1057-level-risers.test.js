// fe2: the transition of a cable route between floors — a pair of risers (one placement), the sleeve in the slab, the vertical in the length of
// the cable (slab + the difference of the heights of the two routes), the check «потребитель на другом этаже», the 3D axes of the two routes
// meet at the riser (continuous), the flow goes through the transition.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    emptyDocument();
    S.ceil = 2700;
    S.elec.eng = true;
    const lv1 = LV().list[0];
    const lv2 = addLevel({ n: 'Этаж 2' });
    ok(lv2.z > lv1.z, 'second level above');
    switchLevel(lv1.id, true);
    const walls = () => {
      const wt = S.wtypes[0].id;
      for (const [a, b] of [
        [P(0, 0), P(6000, 0)],
        [P(6000, 0), P(6000, 4000)],
        [P(6000, 4000), P(0, 4000)],
        [P(0, 4000), P(0, 0)]
      ])
        addEnt({ type: 'wall', a, b, th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    };
    walls();
    const pn = addEnt({ type: 'dev', kind: 'panel', p: P(500, 100), rot: 0, z: 1500, group: null, layer: 'Электрика' });
    // level 2: a consumer without a panel and without a transition
    switchLevel(lv2.id, true);
    walls();
    const so = addEnt({ type: 'dev', kind: 'sock1', p: P(4500, 100), rot: 0, z: 300, group: 2, layer: 'Электрика' });
    let msgs = validate().map(i => i.msg);
    ok(
      msgs.some(m => /Потребитель на другом этаже: нет перехода трассы между этажами/.test(m)),
      'no transition: ' + JSON.stringify(msgs.slice(0, 6)) + typeof criseIssues
    );
    // the pair: one placement on level 1 makes the other half and the sleeve
    switchLevel(lv1.id, true);
    const lo = addEnt({ type: 'dev', kind: 'crise', p: P(3000, 100), rot: 0, layer: 'Электрика' });
    ok(lo.ud === 1, 'the lower half looks up');
    const mate = (LV().ents[lv2.id] || []).find(e => e.type === 'dev' && e.kind === 'crise');
    ok(mate && mate.ud === -1 && dist(mate.p, lo.p) < 1, 'the upper half on level 2 in line');
    ok(
      (LV().ents[lv2.id] || []).some(e => e.type === 'shole' && e.sleeve && dist(e.p, lo.p) < 1),
      'the sleeve in the slab'
    );
    ok(
      !validate().some(i => /Проход кабеля через плиту/.test(i.msg) || /без пары/.test(i.msg)),
      'a made pair has no issues'
    );
    // the routes: panel → lower riser (level 1), upper riser → socket (level 2)
    const w1 = addEnt({
      type: 'wire',
      pts: [pn.p, lo.p],
      group: 2,
      cable: 'ВВГнг(А)-LS 3×2,5',
      method: 'ceil',
      z: methodZ('ceil'),
      from: pn.id,
      to: lo.id,
      layer: 'Электрика'
    });
    const len0 = wireLen(w1);
    const ax1 = wireAxis3(w1).flat();
    const end1 = ax1[ax1.length - 1];
    near(end1[0], lo.p.x, 1, 'route 1 ends at the riser (x)');
    near(end1[1], lo.p.y, 1, 'route 1 ends at the riser (y)');
    switchLevel(lv2.id, true);
    const up = S.ents.find(e => e.type === 'dev' && e.kind === 'crise');
    const w2 = addEnt({
      type: 'wire',
      pts: [up.p, so.p],
      group: 2,
      cable: 'ВВГнг(А)-LS 3×2,5',
      method: 'ceil',
      z: methodZ('ceil'),
      from: up.id,
      to: so.id,
      layer: 'Электрика'
    });
    const ax2 = wireAxis3(w2).flat();
    const st2 = ax2[0];
    near(st2[0], up.p.x, 1, 'route 2 starts at the riser (x)');
    switchLevel(lv1.id, true);
    // the vertical in the length: from the axis of route 1 up to the axis of route 2 (in the coordinates of level 1)
    const k = lv2.z - lv1.z;
    const vert = st2[2] + k - end1[2];
    ok(vert > 2700 - 500, 'the vertical is about a floor: ' + vert);
    const L1 = wireLen(w1);
    near(L1.extra, vert, 1.5, 'the length of route 1 carries the vertical');
    ok(L1.total >= len0.plan + L1.extra, 'total holds the vertical');
    // continuity in 3D: the stub of the upper half starts below the axis of route 2 and the tube of the lower reaches it
    const pr = crisePair(lo);
    ok(pr && pr.lo.d === lo && pr.up.d === mate, 'the pair');
    const V = criseVertical(pr);
    near(V.zLo, end1[2], 1, 'the tube starts at the axis of route 1');
    near(V.zUp, st2[2] + k, 1, 'the tube ends at the axis of route 2 (level 1 coordinates)');
    near(V.len, vert, 1.5, 'the vertical');
    ok(V.slab > 0 && V.len > V.slab, 'the slab is a part of the vertical');
    // the vertical is counted once: a second route to the same riser carries none
    const w1b = addEnt({
      type: 'wire',
      pts: [pn.p, lo.p],
      group: 2,
      cable: 'ВВГнг(А)-LS 3×2,5',
      method: 'ceil',
      z: methodZ('ceil'),
      from: pn.id,
      to: lo.id,
      layer: 'Электрика'
    });
    ok(wireLen(w1b).extra === 0 || w1b.id < w1.id, 'counted on one route only');
    S.ents.splice(S.ents.indexOf(w1b), 1);
    // the flow: the path of route 1 goes up through the transition; on level 2 the riser is the source
    documentState.docVer++;
    const F1 = flowPathOf(w1);
    ok(F1 && F1.sinks.some(s => /Переход на другой этаж/.test(s.name)), 'flow 1 ends in the transition');
    ok(
      F1.runs.some(r => r.pts.some(p => Math.abs(p[2] - V.zUp) < 1.5) && r.pts.some(p => Math.abs(p[2] - V.zLo) < 1.5)),
      'flow 1 runs through the slab up to the upper axis'
    );
    switchLevel(lv2.id, true);
    const F2 = flowPathOf(w2);
    ok(F2 && F2.sources.length === 1 && !F2.noSource, 'flow 2: the riser is the source: ' + (F2 && F2.noSourceText));
    ok(!validate().some(i => /Потребитель на другом этаже/.test(i.msg)), 'with the riser there is no remark');
    // a riser without its pair
    const lone = addEnt({ type: 'dev', kind: 'crise', p: P(5000, 3000), rot: 0, ud: -1, layer: 'Электрика' });
    ok(
      validate().some(i => i.id === lone.id && /без пары/.test(i.msg)),
      'a lone riser is reported'
    );
    // a pair without a sleeve
    switchLevel(lv1.id, true);
    const holes = (LV().ents[lv2.id] || []).filter(e => e.type === 'shole');
    LV().ents[lv2.id].splice(0, LV().ents[lv2.id].length, ...LV().ents[lv2.id].filter(e => !holes.includes(e)));
    documentState.docVer++;
    ok(
      validate().some(i => i.id === lo.id && /Проход кабеля через плиту/.test(i.msg)),
      'no sleeve: reported'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 0);
