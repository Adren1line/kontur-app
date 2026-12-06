// In-floor convector from the models Aquilo FMK (section heating, type conv; docs/MODELS.md, card «Внутрипольный конвектор Aquilo FMK»):
// the baker (12 models ≤ 0.6 MB, records, measured meta), the choice of the model by the width and depth, the stretch to the length (the end with
// the openings and stubs travels as a whole, the slats of the grille are one module repeated with the constant pitch 20 mm), to the width and the depth
// (the top of the grille is z = 0, the openings keep their size), the placeholder until the model is loaded, no procedural graphics of the old convector,
// the connection points T1 / T2 on the ends of the stubs (the shift from the old points is measured), the specification, the output and the checks
// as before, an old project (empty cfg) builds.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const ROOT = path.join(__dirname, '..', '..');
    // --- 1. the baker and the records
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll().models.filter(m => /^aquilo-fmk-/.test(m.id));
    const SIZES = '180x90 180x110 180x140 260x90 260x110 260x140 290x110 290x140 340x110 420x90 420x110 420x140'.split(
      ' '
    );
    ok(built.length === 12, 'twelve convectors in the file: ' + built.length);
    for (const s of SIZES) {
      const m = built.find(x => x.id === 'aquilo-fmk-' + s);
      ok(m, s + ' is not baked');
      ok(m.file.length <= 600 * 1024, s + ' is larger than 0.6 MB');
      const i = libModelInfo('aquilo-fmk-' + s);
      const [w, h] = s.split('x').map(Number);
      ok(i.section === 'heating' && i.type === 'conv' && i.brand === 'Aquilo' && i.series === 'FMK', 'record ' + s);
      ok(i.art === 'уточнить', 'the article is not known: ' + i.art);
      ok(i.parts.join() === 'bar,body' || i.parts.join() === 'body,bar', 'parts of ' + s + ': ' + i.parts);
      ok(i.meta.w === w && i.meta.h === h && i.meta.len === 1000, 'meta size of ' + s);
      near(i.bbox[3] - i.bbox[0], 1000, 0.2, 'length of ' + s);
      near(i.bbox[4] - i.bbox[1], w, 0.2, 'width of ' + s);
      near(i.bbox[5] - i.bbox[2], h, 0.2, 'depth of ' + s);
      ok(i.meta.bar.pitch === 20 && i.meta.bar.w === 5 && i.meta.bar.n === 50, 'slat module of ' + s);
      ok(i.meta.holes.length === 2 && i.meta.holes.every(q => q.d === 30), 'two openings Ø30 of ' + s);
      ok(i.meta.stub.d === 24 && i.meta.stub.x[1] === 885, 'stubs of ' + s);
      ok(/G½″/.test(i.meta.thread), 'thread of ' + s);
      ok(i.name.includes('Aquilo FMK ' + w / 10), 'name of ' + s + ': ' + i.name);
    }
    ok(libModelsOf('heating', 'conv').length === 12, 'twelve records in the database');
    // --- 2. the choice of the model: the sizes of the program (width 180…380, depth 75…150)
    const pick = (w, d) => convPick(w, d).id.replace('aquilo-fmk-', '');
    ok(pick(180, 90) === '180x90' && pick(180, 110) === '180x110', 'exact sizes');
    ok(
      pick(230, 90) === '260x90' &&
        pick(280, 110) === '290x110' &&
        pick(330, 110) === '340x110' &&
        pick(380, 90) === '420x90',
      'widths: ' + [pick(230, 90), pick(280, 110), pick(330, 110), pick(380, 90)]
    );
    ok(pick(180, 75) === '180x90' && pick(180, 125) === '180x140' && pick(180, 150) === '180x140', 'depths');
    for (const w of [180, 230, 280, 330, 380])
      for (const d of [75, 90, 110, 125, 150]) {
        const k = convPick(w, d).meta;
        ok(
          w / k.w >= 0.88 && w / k.w <= 1.28 && d / k.h >= 0.8 && d / k.h <= 1.2,
          `stretch of ${w}x${d} by the model ${k.w}x${k.h}`
        );
      }
    // --- 3. the placeholder until the model is loaded
    S.ents.length = 0;
    const conv = (cfg, p) => ({
      id: 31,
      type: 'rad',
      kind: 'conv',
      p: p || P(2000, 100),
      rot: 0,
      z: null,
      cfg: { ...radDefaults('conv'), ...cfg },
      layer: 'Отопление'
    });
    const e0 = conv({ L: 1000, w: 180, d: 90 });
    const build = e => {
      const mb = MB();
      radBuild(e, mb);
      return mb.meshes();
    };
    const bounds = ms => {
      const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (const m of ms)
        for (let i = 0; i < m.pos.length; i += 3)
          for (let k = 0; k < 3; k++)
            ((b[k] = Math.min(b[k], m.pos[i + k])), (b[k + 3] = Math.max(b[k + 3], m.pos[i + k])));
      return b;
    };
    const k0 = XT.rad.k3(e0).join('|');
    let ms = build(e0);
    let b = bounds(ms);
    ok(
      ms.length === 1 && b[0] === -500 && b[3] === 500 && b[1] === 120 && b[4] === 300 && b[2] === -90 && b[5] === 0,
      'the placeholder is a box by the size: ' + b
    );
    // --- 4. the models are loaded
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    for (const m of built) libModelInject(m.id, kmbDecode(ab(m.rawBuf)));
    ok(XT.rad.k3(e0).join('|') !== k0, 'the 3D key changes when the model arrives');
    const tagsOf = ms => new Set(ms.map(m => m.tag));
    const slats = ms => {
      const xs = new Set();
      for (const m of ms)
        if (m.tag === 'Решётка конвектора')
          for (let i = 0; i < m.pos.length; i += 3) xs.add(Math.round(m.pos[i] * 100) / 100);
      const a = [...xs].sort((p, q) => p - q),
        cl = [];
      for (const x of a) {
        if (!cl.length || x - cl[cl.length - 1][cl[cl.length - 1].length - 1] > 5.5) cl.push([x]);
        else cl[cl.length - 1].push(x);
      }
      return cl.map(c => [c[0], c[c.length - 1]]);
    };
    const body = ms => ms.filter(m => m.tag === 'Конвектор Aquilo FMK');
    for (const L of [1000, 1500, 2500]) {
      const e = conv({ L, w: 180, d: 90 });
      ms = build(e);
      ok(tagsOf(ms).has('Конвектор Aquilo FMK') && tagsOf(ms).has('Решётка конвектора'), 'tags: ' + [...tagsOf(ms)]);
      const bb = bounds(body(ms));
      near(bb[0], -L / 2, 0.1, 'left end ' + L);
      near(bb[3], L / 2, 0.1, 'right end ' + L);
      near(bb[1], 120, 0.1, 'near edge ' + L);
      near(bb[4], 300, 0.1, 'far edge ' + L);
      near(bb[2], -90, 0.1, 'bottom ' + L);
      near(bb[5], 0, 0.1, 'top ' + L);
      // the grille: one module repeated, the pitch is constant for every length
      const sl = slats(ms);
      ok(sl.length === convSlats(convPick(180, 90), L), `slats of ${L}: ${sl.length}`);
      ok(sl.length === Math.floor((L - 20) / 20) + 1, 'number of slats ' + sl.length);
      for (let i = 0; i < sl.length; i++) {
        near(sl[i][1] - sl[i][0], 5, 0.01, 'slat width');
        near(sl[i][0], -L / 2 + 5 + i * 20, 0.01, `slat ${i} of ${L}`);
      }
      ok(sl[sl.length - 1][1] <= L / 2 - 10 + 0.01, 'the last slat is inside the end wall');
      // the end with the stubs: the same distance from the end for every length
      const stubs = body(ms).flatMap(m => {
        const o = [];
        for (let i = 0; i < m.pos.length; i += 3)
          if (Math.abs(m.pos[i + 2] - -56) < 13 && m.pos[i] > L / 2 - 125 && m.pos[i] < L / 2 - 110) o.push(m.pos[i]);
        return o;
      });
      ok(
        stubs.length > 0 && stubs.every(x => Math.abs(x - (L / 2 - 115)) < 0.2),
        'the stub ends sit 115 mm from the end for ' + L
      );
    }
    // the shortest convector of the catalogue ranges (1000) and a short one: the slats still fit
    ms = build(conv({ L: 600, w: 180, d: 90 }));
    near(bounds(body(ms))[0], -300, 0.1, 'short: left end');
    ok(slats(ms).length === 30, 'short: slats ' + slats(ms).length);
    // --- 5. width and depth of the program: the near edge at 120 mm from the wall, the far one by the width, the bottom by the depth
    for (const w of [180, 230, 280, 330, 380])
      for (const d of [75, 90, 110, 125, 150]) {
        const e = conv({ L: 1200, w, d });
        ms = build(e);
        const bb = bounds(ms);
        near(bb[1], 120, 0.1, `edge ${w}x${d}`);
        near(bb[4], 120 + w, 0.1, `width ${w}x${d}`);
        near(bb[2], -d, 0.1, `depth ${w}x${d}`);
        near(bb[5], 0, 0.1, `top ${w}x${d}`);
        near(bb[0], -600, 0.1, `length ${w}x${d}`);
        near(bb[3], 600, 0.1, `length ${w}x${d}`);
        ok(slats(ms).length === 60, `slats ${w}x${d}: ${slats(ms).length}`);
        // the openings keep their size: the stub is 24 mm in the section whatever the stretch
        const zs = [];
        for (const m of body(ms))
          for (let i = 0; i < m.pos.length; i += 3)
            if (Math.abs(m.pos[i] - (600 - 115)) < 0.2 && m.pos[i + 1] > 120 + 22 && m.pos[i + 1] < 120 + w - 22)
              zs.push(m.pos[i + 2]);
        ok(zs.length > 0 && Math.max(...zs) - Math.min(...zs) < 24.5 + 40, `stub of ${w}x${d}`);
      }
    // beyond the range of the stretch (0,7…1,4) the graphics is clamped, the plan outline keeps the size
    ms = build(conv({ L: 1000, w: 100, d: 90 }));
    near(bounds(ms)[4], 120 + 126, 0.1, 'clamped width (0,7 of 180)');
    const pl = radPoly(conv({ L: 1000, w: 100, d: 90 }));
    near(Math.max(...pl.map(q => q.y)) - Math.min(...pl.map(q => q.y)), 100, 0.1, 'the outline of the plan is true');
    // --- 6. the grille colour, the fan, no procedural graphics left
    const OLD = ['#b9905a', '#3a3f45', '#9a9182'];
    const hexOf = c =>
      '#' +
      c
        .map(v =>
          Math.round(v * 255)
            .toString(16)
            .padStart(2, '0')
        )
        .join('');
    ms = build(conv({ L: 1000, w: 180, d: 90 }));
    ok(
      ms.every(m => !OLD.includes(hexOf(m.color))),
      'no colours of the old drawing'
    );
    ok(!tagsOf(ms).has('Вентилятор конвектора'), 'no fan by default');
    ms = build(conv({ L: 1000, w: 180, d: 90, fan: true }));
    ok(
      tagsOf(ms).has('Вентилятор конвектора') && tagsOf(ms).has('Конвектор Aquilo FMK'),
      'the fan box stays (no model with a fan yet): ' + [...tagsOf(ms)]
    );
    ms = build(conv({ L: 1000, w: 180, d: 90, grille: '#aa3300' }));
    ok(
      ms.filter(m => m.tag === 'Решётка конвектора').every(m => hexOf(m.color) === '#aa3300'),
      'the colour of the grille from the config'
    );
    // --- 7. connection points T1 / T2: the ends of the stubs, out through the openings
    const T = e => allInstPorts().filter(q => q.inst === e);
    for (const [L, w, d] of [
      [1000, 180, 90],
      [1500, 230, 90],
      [2500, 180, 110],
      [1200, 380, 150]
    ]) {
      S.ents.length = 0;
      const e = addEnt({
        type: 'rad',
        kind: 'conv',
        p: P(2000, 100),
        rot: 0,
        z: null,
        cfg: { ...radDefaults('conv'), L, w, d },
        layer: 'Отопление'
      });
      const ps = T(e);
      ok(
        ps.length === 2 && ps[0].k === 'wsup' && ps[1].k === 'wret' && ps[0].s === 'ot' && ps[1].s === 'otr',
        'T1 / T2: ' + ps.map(q => q.k)
      );
      ok(/Т1/.test(ps[0].n) && /Т2/.test(ps[1].n), 'labels');
      near(ps[0].p.x, 2000 + L / 2 - 115, 0.2, 'x of T1 ' + L);
      near(ps[1].p.x, ps[0].p.x, 0.01, 'T1 and T2 at the same distance from the end');
      // rot 0: the local y goes to −y of the plan, so the wall side (T1) has the greater y
      ok(
        ps[0].p.y > ps[1].p.y && ps[0].p.y < 100 - 120 && ps[1].p.y > 100 - 120 - w,
        'T1 is nearer to the wall, both are inside the trough ' + JSON.stringify([L, w, d, ps[0].p, ps[1].p])
      );
      near(ps[0].z, convPorts(radModel(e), 120)[0].p[2], 0.01, 'z');
      ok(ps[0].z < -20 && ps[0].z > -d, 'the points lie in the trough: ' + ps[0].z);
      ok(ps[0].dir[0] === 1 && ps[0].dir[1] === 0 && ps[0].dir[2] === 0, 'the direction is out through the end');
      ok(
        portAt(ps[0].p, 20, 'ot').inst === e && portAt(ps[1].p, 20, 'ot').s === 'otr',
        'the pipe command snaps to the points'
      );
      // the points do not depend on the loading of the model: they come from the record
      near(
        convPorts(radModel(e), 120)[1].p[1] - convPorts(radModel(e), 120)[0].p[1],
        convPick(w, d).meta.holes[1].y - convPick(w, d).meta.holes[0].y,
        0.01,
        'the spacing of the stubs'
      );
    }
    // the shift from the old points of the program (the old projects: pipes drawn to the old points stay where they are)
    const eo = conv({ L: 1000, w: 180, d: 90 });
    const old = [
      [500 - 60, 120 + 90, -90 + 20],
      [500 - 110, 120 + 90, -90 + 20]
    ];
    const nw = convPorts(radModel(eo), 120).map(q => q.p);
    const sh = nw.map((q, i) => Math.hypot(q[0] - old[i][0], q[1] - old[i][1], q[2] - old[i][2]));
    console.log('shift of T1 / T2 from the old points, mm:', sh.map(v => v.toFixed(1)).join(' / '));
    ok(sh[0] > 50 && sh[0] < 70 && sh[1] > 20 && sh[1] < 35, 'the measured shift: ' + sh);
    // --- 8. the specification, the output and the checks are as before
    S.ents.length = 0;
    const e = addEnt({
      type: 'rad',
      kind: 'conv',
      p: P(2000, 100),
      rot: 0,
      z: null,
      cfg: { ...radDefaults('conv'), L: 1000, w: 180, d: 90 },
      layer: 'Отопление'
    });
    const rows = {};
    const put = (sec, k, o, f) => {
      const r = (rows[k] = rows[k] || { name: o.name, q: 0, ids: [] });
      f(r);
      ok(sec === 'Отопление: приборы', 'section');
    };
    XT.rad.spec(e, put);
    const nm = 'Внутрипольный конвектор естественный 180×90×1000';
    ok(
      rows['r' + nm] && rows['r' + nm].name === nm + ', 284 Вт (ΔT 50)',
      'the row of the device: ' + JSON.stringify(rows)
    );
    ok(
      rows.cv && rows.cv.name === 'Подключение конвектора: термоклапан с сервоприводом + гибкая подводка',
      'the connection row'
    );
    ok(Object.keys(rows).length === 2, 'two rows: ' + Object.keys(rows));
    e.cfg.fan = true;
    for (const k in rows) delete rows[k];
    XT.rad.spec(e, put);
    ok(rows.cvt && rows['rВнутрипольный конвектор с вентилятором 180×90×1000'], 'the fan rows: ' + Object.keys(rows));
    e.cfg.fan = false;
    const M = radModel(e);
    near(M.Qn, 283.5, 0.01, 'rated output');
    ok(M.D === 180 && M.H === 90 && M.W === 1000 && M.z0 === -90, 'the geometry of the item (plan, niche)');
    ok(
      XT.rad.cut(e, 'floor').length === 4 && XT.rad.cut(e, 'wall') === null,
      'the convector cuts the floor, the outline is the plan size'
    );
    const poly = XT.rad.cut(e, 'floor');
    near(Math.abs(polyArea(poly)), 1000 * 180, 0.5, 'the area of the cut');
    // --- 9. an old project: the convector without the config builds, the project holds no geometry
    const o2 = { id: 32, type: 'rad', kind: 'conv', p: P(3000, 100), rot: 0, z: null, cfg: {}, layer: 'Отопление' };
    ms = build(o2);
    ok(tagsOf(ms).has('Конвектор Aquilo FMK'), 'the old convector gets the model: ' + [...tagsOf(ms)]);
    near(bounds(ms)[4] - bounds(ms)[1], 230, 0.1, 'default width 230');
    ok(
      !JSON.stringify(e).includes('Float32') && !('model' in e.cfg),
      'the project keeps no geometry and no id of the model'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
