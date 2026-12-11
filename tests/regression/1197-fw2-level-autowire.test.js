// fw2: the auto wiring between floors — the panel on level 1, the consumers on level 2: the group reaches them through the channel between the
// floors (a riser pair), the length is the horizontal of level 1 + the vertical + the horizontal of level 2, the sign of the transition on both
// floors, no channel in the project → the riser at the wall by the panel + the warning; a hole in the slab / a vent shaft in the project is
// taken as the channel (no warning); every group has its own cable through the slab; the wires keep out of the walls.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const build = extra => {
      emptyDocument();
      S.ceil = 2700;
      S.elec.eng = true;
      const lv1 = LV().list[0];
      const lv2 = addLevel({ n: 'Этаж 2' });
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
      const s1 = addEnt({ type: 'dev', kind: 'sock1', p: P(2000, 100), rot: 0, z: 300, group: 2, layer: 'Электрика' });
      switchLevel(lv2.id, true);
      walls();
      const a = addEnt({ type: 'dev', kind: 'sock1', p: P(4500, 100), rot: 0, z: 300, group: 2, layer: 'Электрика' });
      const b = addEnt({ type: 'dev', kind: 'sock1', p: P(4500, 3000), rot: 0, z: 300, group: 2, layer: 'Электрика' });
      const c = addEnt({ type: 'dev', kind: 'sock1', p: P(1500, 3000), rot: 0, z: 300, group: 3, layer: 'Электрика' });
      if (extra) extra(lv1, lv2);
      switchLevel(lv1.id, true);
      return { lv1, lv2, pn, s1, a, b, c };
    };
    const lvEnts = id => (LV().cur === id ? S.ents : LV().ents[id]);
    const risers = id => lvEnts(id).filter(e => e.type === 'dev' && e.kind === 'crise');
    const wires = (id, g) => lvEnts(id).filter(w => w.type === 'wire' && (g == null || w.group === g));
    const wallsOf = id => lvEnts(id).filter(e => e.type === 'wall');
    const clash = id => {
      for (const w of wires(id))
        for (let i = 0; i + 1 < w.pts.length; i++)
          for (const wl of wallsOf(id)) {
            const X = segSeg(w.pts[i], w.pts[i + 1], wl.a, wl.b);
            if (X) return `wire ${w.id} crosses wall ${wl.id}`;
          }
      return null;
    };

    // 1) no channel in the project: the riser by the panel at the wall + the warning
    let T = build();
    autoWirePanel();
    ok(S.ents.some(e => e.id === T.pn.id), 'still on level 1');
    const lo = risers(T.lv1.id);
    ok(lo.length === 1 && lo[0].ud === 1 && lo[0].noCh, 'one lower riser, no channel');
    const up = risers(T.lv2.id);
    ok(up.length === 1 && up[0].ud === -1 && dist(up[0].p, lo[0].p) < 1, 'the upper half in line on level 2');
    ok(dist(lo[0].p, T.pn.p) < 1500, 'the riser is beside the panel: ' + dist(lo[0].p, T.pn.p));
    ok(
      lvEnts(T.lv2.id).some(e => e.type === 'shole' && dist(e.p, lo[0].p) < 1),
      'the sleeve in the slab'
    );
    let msgs = validate().map(i => i.msg);
    ok(
      msgs.some(m => /Нет канала между этажами/.test(m)),
      'the warning: no channel; got ' + JSON.stringify(msgs.slice(0, 5))
    );
    ok(!msgs.some(m => /Проход кабеля через плиту|без пары/.test(m)), 'the sleeve and the pair are fine');
    ok(!msgs.some(m => /Потребитель на другом этаже/.test(m)), 'the consumers have the transition');
    // group 2: panel → (socket of level 1) → riser, level 2: riser → a → b
    const g1 = wires(T.lv1.id, 2),
      g2 = wires(T.lv2.id, 2);
    ok(g1.some(w => w.to === lo[0].id || w.from === lo[0].id), 'group 2 reaches the riser on level 1');
    ok(g2.length === 2 && g2.every(w => w.group === 2), 'group 2 on level 2: two lines');
    ok(g2.some(w => w.from === up[0].id || w.to === up[0].id), 'group 2 leaves the riser on level 2');
    ok(
      wires(T.lv2.id, 3).some(w => w.from === up[0].id || w.to === up[0].id),
      'group 3 has its own line from the same riser'
    );
    ok(!clash(T.lv1.id) && !clash(T.lv2.id), 'no wire through a wall: ' + clash(T.lv1.id) + clash(T.lv2.id));
    // the length: horizontal 1 + vertical + horizontal 2
    const pr = crisePair(lo[0]);
    const V = criseVertical(pr);
    const k = T.lv2.z - T.lv1.z;
    ok(V.len > V.slab, 'the vertical holds the slab: ' + V.len);
    near(V.len, k + (V.zUp - k) - V.zLo, 1, 'the vertical is the difference of the heights of the two routes plus the floor height');
    const feed = g1.find(w => w.to === lo[0].id || w.from === lo[0].id);
    const first = g1.filter(w => w.to === lo[0].id || w.from === lo[0].id).sort((x, y) => x.id - y.id)[0];
    const L1 = wireLen(first);
    near(L1.extra, V.len, 1.5, 'the line to the riser carries the vertical');
    ok(feed && wireLen(feed).total >= wireLen(feed).plan, 'sane');
    const sum2 = g2.reduce((s, w) => s + withLevel(T.lv2.id, () => wireLen(w).total), 0);
    const sum1 = g1.reduce((s, w) => s + wireLen(w).total, 0);
    const horiz1 = g1.reduce((s, w) => s + wireLen(w).plan, 0);
    const horiz2 = g2.reduce((s, w) => s + withLevel(T.lv2.id, () => wireLen(w).plan), 0);
    ok(sum1 + sum2 >= horiz1 + horiz2 + V.len - 1, 'group length holds both horizontals and the vertical');
    near(
      sum1 + sum2,
      g1.reduce((s, w) => s + wireLen(w).total, 0) + sum2,
      1,
      'the sum is the sum'
    );
    // group 3 has its own vertical (a cable of its own through the slab)
    const w3 = wires(T.lv1.id, 3).filter(w => w.to === lo[0].id || w.from === lo[0].id)[0];
    ok(w3 && Math.abs(wireLen(w3).extra - V.len) < 1.5, 'group 3 carries its own vertical');
    // 3D of the riser and the continuity of the axes
    ok(DEVK.crise.mesh(lo[0]), '3D of the vertical');
    const ax = wireAxis3(first).flat();
    near(ax[ax.length - 1][2], V.zLo, 1, 'the axis of the line ends where the vertical starts');
    // running again changes nothing
    const n0 = wires(T.lv1.id).length + wires(T.lv2.id).length;
    autoWirePanel();
    ok(wires(T.lv1.id).length + wires(T.lv2.id).length === n0, 'a second run adds nothing');
    ok(risers(T.lv1.id).length === 1, 'and no second riser');

    // 2) a hole in the slab of level 2 is the channel: no warning, the riser at the hole
    T = build((l1, l2) => {
      addEnt({ type: 'shole', shape: 'round', d: 150, w: 150, h: 150, rot: 0, p: P(3000, 2000), sleeve: true, layer: 'Электрика' });
    });
    autoWirePanel();
    const lo2 = risers(T.lv1.id);
    ok(lo2.length === 1 && dist(lo2[0].p, P(3000, 2000)) < 1 && !lo2[0].noCh, 'the riser takes the hole of the project');
    msgs = validate().map(i => i.msg);
    ok(!msgs.some(m => /Нет канала между этажами|Проход кабеля через плиту/.test(m)), 'no remarks with a channel');
    ok(
      lvEnts(T.lv2.id).filter(e => e.type === 'shole').length === 1,
      'no second hole next to the existing one'
    );

    // 3) a floor that is not next to the panel: not wired, said so
    T = build();
    addLevel({ n: 'Этаж 3' });
    const lv3 = LV().list.find(l => l.n === 'Этаж 3');
    switchLevel(lv3.id, true);
    addEnt({ type: 'dev', kind: 'sock1', p: P(1000, 1000), rot: 0, z: 300, group: 4, layer: 'Электрика' });
    switchLevel(T.lv1.id, true);
    autoWirePanel(new Set([4]));
    ok(wires(lv3.id).length === 0, 'the third floor is not wired through the second');

    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 0);
