setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    S.ceil = 2700;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const r = agApply(
      [
        { op: 'wall', ref: 'a', a: [0, 0], b: [9000, 0], th: 200, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'b', a: [0, 0], b: [0, 4000], th: 200, kind: 'ext', src: 'text' },
        { op: 'wall', ref: 'c', a: [9000, 0], b: [9000, 4000], th: 200, kind: 'ext', src: 'text' }
      ],
      { runId: 'g' }
    );
    ok(!r.errors.length, 'walls');
    const mk = (use, pts, cfg, doors) =>
      addEnt({
        type: 'glass',
        use,
        layer: ensureLayer('Стекло'),
        pts: pts.map(([x, y]) => P(x, y)),
        cfg: { use, ...cfg },
        doors: doors || {}
      });
    sceneState.raw = true;
    const build = e => {
      const g = XT.glass.build3(e);
      const ms = g.raw;
      ok(ms && ms.length, 'meshes of ' + e.id);
      const tags = {};
      let n = 0;
      const xs = e.pts.map(p => p.x),
        ys = e.pts.map(p => p.y);
      for (const m of ms) {
        tags[m.tag || ''] = (tags[m.tag || ''] || 0) + m.pos.length / 9;
        n += m.pos.length / 9;
        for (let i = 0; i < m.pos.length; i += 3) {
          const x = m.pos[i],
            y = m.pos[i + 1],
            z = m.pos[i + 2];
          ok(isFinite(x) && isFinite(y) && isFinite(z), 'finite ' + m.tag);
          ok(
            x > Math.min(...xs) - 1300 &&
              x < Math.max(...xs) + 1300 &&
              y > Math.min(...ys) - 1300 &&
              y < Math.max(...ys) + 1300,
            'in plan bounds: ' + m.tag
          );
          ok(z > -60 && z < 2760, 'in height bounds: ' + m.tag + ' z=' + z);
        }
      }
      return { tags, n, R: XT.glass.calc(e) };
    };
    const has = (t, re) => Object.keys(t.tags).some(k => re.test(k));
    // 1. corner screen, the door hangs on glass
    let t = build(
      mk(
        'shower',
        [
          [100, 1000],
          [1000, 1000],
          [1000, 100]
        ],
        {},
        { 1: { type: 'hinge', w: 650, pos: 'l', swing: 'out' } }
      )
    );
    ok(
      has(t, /^Стекло/) && has(t, /Петля стекло–стекло/) && has(t, /Коннектор стена–стекло/) && has(t, /Ручка/),
      'corner screen parts ' + Object.keys(t.tags)
    );
    ok(has(t, /Уплотнители/), 'seals');
    ok(t.R.items.some(i => i.k === 'bar') === has(t, /Штанга стабилизирующая/), 'bar as in the calc');
    ok(t.n < 16000, 'triangles ' + t.n);
    // 2. the door on the wall
    t = build(
      mk(
        'shower',
        [
          [2200, 100],
          [2200, 1300]
        ],
        {},
        { 0: { type: 'hinge', w: 650, pos: 'l', swing: 'out' } }
      )
    );
    ok(has(t, /Петля стена–стекло/), 'wall hinge ' + Object.keys(t.tags));
    // 3. sliding
    t = build(
      mk(
        'shower',
        [
          [3400, 100],
          [3400, 1700]
        ],
        { handle: 'knob' },
        { 0: { type: 'slide', w: 800, pos: 'r' } }
      )
    );
    ok(
      has(t, /Штанга-направляющая/) && has(t, /Ролик/) && has(t, /Держатель/) && has(t, /Направляющая нижняя/),
      'sliding ' + Object.keys(t.tags)
    );
    // 4. walk-in panel: a bar is needed and it ends on a wall or on the ceiling
    t = build(
      mk(
        'shower',
        [
          [4800, 100],
          [4800, 1100]
        ],
        { fixB: 'u' },
        {}
      )
    );
    ok(has(t, /Штанга стабилизирующая/) && has(t, /Профиль П-образный нижний/), 'walk-in ' + Object.keys(t.tags));
    // 5. partition in profiles with a pivot door, wall to wall
    t = build(
      mk(
        'part',
        [
          [8900, 2500],
          [100, 2500]
        ],
        {},
        { 0: { type: 'pivot', w: 900, pos: 'c' } }
      )
    );
    ok(
      has(t, /Ось маятниковая/) && has(t, /пристенный/) && has(t, /верхний/) && has(t, /нижний/),
      'partition ' + Object.keys(t.tags)
    );
    // 6. a door in a frame
    t = build(
      mk(
        'part',
        [
          [6200, 100],
          [6200, 1600]
        ],
        { h: 2100 },
        { 0: { type: 'frame', w: 800, pos: 'r', swing: 'out' } }
      )
    );
    ok(has(t, /Рамка двери/) && has(t, /Петля карточная/), 'frame door ' + Object.keys(t.tags));
    // 7. every handle, profile and threshold kind builds
    for (const handle of ['', 'knob', 'pull300', 'pull450', 'towel', 'slot'])
      for (const fix of ['emb', 'surf', 'u', 'clampP'])
        for (const thr of ['none', 'alu', 'glass', 'step'])
          build(
            mk(
              'shower',
              [
                [7600, 100],
                [7600, 1300]
              ],
              { gk: 'fluted', handle, thr, fixB: fix, fixT: fix, fixW: fix, h: 0 },
              { 0: { type: 'hinge', w: 700, pos: 'r' } }
            )
          );
    // an embedded channel is sunk: the glass goes below the floor mark and the channel does not rise above it
    const e = mk(
      'part',
      [
        [100, 3300],
        [3000, 3300]
      ],
      { fixB: 'emb', fixT: 'emb', fixW: 'emb' },
      {}
    );
    const R = XT.glass.calc(e);
    ok(
      R.panels[0].z < 0 && R.panels[0].z + R.panels[0].h > 2700,
      'embedded glass ' + R.panels[0].z + ' ' + R.panels[0].h
    );
    sceneState.raw = false;
    console.log('ALL OK');
  } catch (err) {
    sceneState.raw = false;
    console.log('ERR', err.stack);
  }
}, 150);
