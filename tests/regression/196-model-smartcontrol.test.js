// Second manufacturer model: the concealed thermostat GROHE Grohtherm SmartControl on 3 outputs (square plate, 3 buttons) with Rapido SmartBox
// (models/src/plumbing/shs/grohe-smartcontrol-3, set variant 'smartcontrol-3' of 'grohe-smartbox-sets'). The baker: metres → mm, the axes of the model
// (Y up, Z from the wall) → Контур, a part marked drop (the piece of the wall that came with the model, 400 × 400 × 10 at Z −10…0) is not built and
// nothing of the box is lost; the file is ≤ 0.6 MB; the plate is 158 × 158, the box goes ≈100 mm into the wall. The set builds the model (the plate on
// the finished face, the centre on the axis of the mixer; no wall) and the procedural graphics without it; the connection points are the generator's
// plus the optional third output (free: no note); the spec row; the project keeps only ids; the niche of the body takes its depth from the model
// and the existing check «wall-niches» reports a wall that is too thin.
(async () => {
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 300)); // the application initialises on a timer
    window.__legacySample = false;
    const ROOT = path.join(__dirname, '..', '..');
    const ID = 'grohe-smartcontrol-3';
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const mod = baker.buildAll().models.find(m => m.id === ID);
    ok(mod, ID + ' is not baked');
    // --- 1. the baker
    ok(mod.file.length <= 600 * 1024, 'kmb is larger than 0.6 MB: ' + mod.file.length);
    console.log(
      'kmb',
      mod.file.length,
      'bytes (raw',
      mod.raw,
      '), tris',
      mod.header.tris,
      JSON.stringify(mod.header.stat)
    );
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const dec = kmbDecode(ab(mod.rawBuf));
    ok(!dec.parts.wall && !mod.header.parts.some(p => p.id === 'wall'), 'there is no part «wall»');
    ok(mod.header.stat.dropped === 176, 'the piece of the wall: 176 triangles dropped, got ' + mod.header.stat.dropped);
    const rng = (id, f) => {
      const o = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], n: 0 };
      for (const c of id ? dec.parts[id] : Object.values(dec.parts).flat())
        for (let k = 0; k < c.v.length; k += 3) {
          if (f && !f(c.v[k], c.v[k + 1], c.v[k + 2])) continue;
          o.n++;
          for (let q = 0; q < 3; q++) {
            o.lo[q] = Math.min(o.lo[q], c.v[k + q]);
            o.hi[q] = Math.max(o.hi[q], c.v[k + q]);
          }
        }
      return o;
    };
    // no triangle of the wall: nothing wider or taller than the plate (158) — the wall was 400 × 400 — in the plane y −10…0 and anywhere else
    let wide = 0,
      inPlane = 0;
    for (const id in dec.parts)
      for (const c of dec.parts[id])
        for (let t = 0; t < c.i.length; t += 3) {
          const vs = [0, 1, 2].map(k => [...c.v.subarray(c.i[t + k] * 3, c.i[t + k] * 3 + 3)]);
          if (vs.some(v => Math.abs(v[0]) > 100 || Math.abs(v[2]) > 100)) wide++;
          if (
            vs.every(v => v[1] >= -10.01 && v[1] <= 0.01) &&
            vs.some(v => Math.abs(v[0]) > 100 || Math.abs(v[2]) > 100)
          )
            inPlane++;
        }
    ok(wide === 0 && inPlane === 0, 'wall triangles left in the model: ' + wide + '/' + inPlane);
    const all = rng();
    near(all.hi[0] - all.lo[0], 158, 1, 'the width of the model');
    near(all.hi[2] - all.lo[2], 158, 1, 'the height of the model');
    // nothing of the box is lost: the box part is the whole SmartBox (146 × 146, y −101.5…−10)
    const bx = rng('box');
    near(bx.lo[1], -101.5, 0.2, 'the box: the back');
    near(bx.hi[1], -10, 0.2, 'the box: the front frame');
    near(bx.hi[0] - bx.lo[0], 146, 1, 'the box: width');
    near(bx.hi[2] - bx.lo[2], 146, 1, 'the box: height');
    ok(
      dec.parts.box
        .map(c => c.mat)
        .sort()
        .join() === 'material17,material18' && dec.parts.box.every(c => c.i.length > 0),
      'the box has both materials'
    );
    ok(
      dec.parts.box.find(c => c.mat === 'material18').i.length / 3 > 1000,
      'the frame and the back of the box (material18) are in the model, not dropped with the wall'
    );
    near(all.lo[1], -101.5, 2, 'the depth of the body in the wall ≈100');
    // the plate 158 × 158 on the wall face; the buttons, the knob, the screws
    const pl = rng('plate');
    near(pl.hi[0] - pl.lo[0], 158, 1, 'the plate: width');
    near(pl.hi[2] - pl.lo[2], 158, 1, 'the plate: height');
    near(pl.lo[1], 0, 0.2, 'the plate stands on the face plane (y = 0)');
    near((pl.lo[0] + pl.hi[0]) / 2, 0, 0.5, 'the plate: centre x');
    near((pl.lo[2] + pl.hi[2]) / 2, 0, 0.5, 'the plate: centre z');
    const bt = rng('buttons');
    ok(bt.lo[0] > -62 && bt.hi[0] < 62 && bt.hi[1] > 25 && bt.hi[1] < 31, 'three buttons on the plate');
    const kn = rng('knob');
    near(kn.hi[0] - kn.lo[0], 48, 1, 'the knob Ø48');
    ok(kn.hi[2] < 0 && kn.lo[2] > -70, 'the knob is under the buttons');
    ok(rng('screws').hi[0] - rng('screws').lo[0] > 150, 'four screws in the corners');
    // --- 2. the database
    const info = libModelInfo(ID);
    ok(info && info.brand === 'GROHE' && info.type === 'shs' && info.section === 'plumbing', 'db record');
    ok(info.art === 'уточнить', 'the article is «уточнить»');
    ok(libModelDefault('plumbing', 'shs', 'GROHE').id === ID, 'default model of GROHE showers');
    ok(
      info.embed && info.embed.part === 'box' && Math.abs(info.embed.depth - 101.5) < 0.2,
      'embed: the depth of the body'
    );
    ok(info.embed.box[3] === 73 && info.embed.box[2] === -73 && info.embed.box[5] === 73, 'embed: the box');
    ok(JSON.stringify(info).length < 1200, 'a record has no geometry');
    ok(
      libModelsOf('plumbing', 'inst', 'TECE').length >= 1 && libModelInfo('tece-9300000').embed === undefined,
      'TECE has no embed'
    );
    // --- 3. the set
    const MS = sanM('grohe-smartbox-sets', 'shs');
    const V = MS.variants.find(v => v.k === 'smartcontrol-3');
    ok(V && V.ctrl === 'smart' && V.shape === 'cube' && V.model === ID && V.out3, 'the variant of the set');
    ok(MS.variants.length === 6, 'the other variants are still there');
    S.ents.length = 0;
    S.wtypes = defaultWallTypes();
    documentState.docVer++;
    const mkWall = th => {
      S.ents.length = 0;
      documentState.docVer++;
      return addEnt({ type: 'wall', a: P(0, 0), b: P(4000, 0), th, h: 2700, z: 0, layer: 'Стены' });
    };
    const w = mkWall(200);
    const mk = (cfg, x = 2000) => {
      const pl0 = placeOnWall(P(x, 0), 'wall');
      return addEnt({
        type: 'fix',
        kind: 'shsys',
        p: pl0.host ? pl0.p : P(x, 0),
        rot: pl0.host ? pl0.rot : 0,
        host: pl0.host || null,
        z: 0,
        cfg: { ...FIXK.shsys.cfg(), model: 'grohe-smartbox-sets', v: 'smartcontrol-3', ...cfg },
        layer: 'Сантехника'
      });
    };
    const e = mk({ z: 1100 });
    const build = x => {
      const mb = MB();
      FIXK.shsys.build(mb, x);
      return mb.meshes();
    };
    const bnd = (ms, tag) => {
      const o = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], n: 0 };
      for (const m of ms)
        if (m.tag === tag)
          for (let i = 0; i < m.pos.length; i += 3) {
            o.n++;
            for (let q = 0; q < 3; q++) {
              o.lo[q] = Math.min(o.lo[q], m.pos[i + q]);
              o.hi[q] = Math.max(o.hi[q], m.pos[i + q]);
            }
          }
      return o;
    };
    // without the model (still loading / unavailable): procedural graphics
    libState.fetcher = () => Promise.reject(new Error('offline'));
    const warn0 = console.warn;
    console.warn = () => {};
    const k0 = XT.fix.k3(e).join('|');
    const m0 = build(e);
    ok(
      m0.some(m => m.tag === 'Rapido SmartBox (скрытая часть)') && m0.some(m => m.tag === 'Кнопки SmartControl'),
      'procedural SmartBox and buttons'
    );
    ok(!m0.some(m => m.tag === 'Накладная термостата'), 'no model parts without the model');
    const pb = bnd(m0, 'Rapido SmartBox (скрытая часть)');
    near(pb.lo[1], -101.5, 0.2, 'procedural box: the depth is the model one');
    await libModelLoad(ID);
    console.warn = warn0;
    ok(!libModelReady(ID), 'the load failed');
    libModelInject(ID, dec);
    ok(libModelReady(ID) && XT.fix.k3(e).join('|') !== k0, 'the 3D key changes when the model is ready');
    // with the model
    const m1 = build(e);
    const tags = new Set(m1.map(m => m.tag));
    for (const t of [
      'Накладная термостата',
      'Кнопки SmartControl',
      'Ручка температуры',
      'Rapido SmartBox (скрытая часть)'
    ])
      ok(tags.has(t), 'part of the model in the scene: ' + t);
    ok(!m1.some(m => m.lod), 'no LOD parts');
    const mp = bnd(m1, 'Накладная термостата');
    near(mp.hi[0] - mp.lo[0], 158, 1, 'scene: the plate width');
    near(mp.hi[2] - mp.lo[2], 158, 1, 'scene: the plate height');
    near(mp.lo[1], 0, 0.2, 'scene: the plate on the finished face of the wall');
    near((mp.lo[0] + mp.hi[0]) / 2, 0, 0.5, 'scene: the plate is centred on the item');
    near((mp.lo[2] + mp.hi[2]) / 2, 1100, 0.5, 'scene: the centre of the plate is the axis of the mixer');
    const mb1 = bnd(m1, 'Rapido SmartBox (скрытая часть)');
    near(mb1.lo[1], -101.5, 0.2, 'scene: the body goes 101.5 mm into the wall');
    let far = 0;
    for (const m of m1)
      if (
        [
          'Накладная термостата',
          'Кнопки SmartControl',
          'Ручка температуры',
          'Rapido SmartBox (скрытая часть)',
          'Винты накладной'
        ].includes(m.tag)
      )
        for (let i = 0; i < m.pos.length; i += 3)
          if (Math.abs(m.pos[i]) > 100 || Math.abs(m.pos[i + 2] - 1100) > 100) far++;
    ok(far === 0, 'no wall piece in the scene (nothing wider than 200 around the plate): ' + far);
    // the model parts replace the procedural plate: no second plate
    ok(!m1.some(m => m.tag === 'Термостат SmartControl (накладка)'), 'no procedural plate with the model');
    // the generated parts stay: the top shower bracket, the hose output, the stub of the third output
    for (const t of ['Верхний душ', 'Ручной душ', 'Шланг', 'Скрытая подводка ½″', '3-й выход SmartBox (заглушка)'])
      ok(tags.has(t), 'generator part: ' + t);
    // --- 4. the connection points: the generator's inlets + the optional third output
    const ps = portsOf(e);
    const ref = portsOf(mk({ v: '34872000', z: 1100 }, 900));
    const g = ps.filter(q => !q.opt),
      r = ref.filter(q => !q.opt);
    ok(
      g.length === 2 && r.length === 2 && ps.length === 3 && ref.length === 2,
      'ports: 2 inlets + the third output (the other sets have 2)'
    );
    for (const s of ['gvs', 'hvs']) {
      const a = g.find(q => q.s === s),
        b = r.find(q => q.s === s);
      near(Math.abs(a.x), Math.abs(b.x), 0.01, s + ' inlet x as the generator');
      near(a.y, b.y, 0.01, s + ' inlet y as the generator');
      near(a.z, 1100 - 73, 0.01, s + ' inlet z: the bottom of the SmartBox (the model)');
      ok(a.d === 20, s + ' inlet Ø20');
    }
    const q3 = ps.find(q => q.opt);
    ok(
      q3 && q3.out && q3.s === 'hvs' && q3.d === 20 && /3-й выход \(излив \/ форсунки\)/.test(q3.n),
      'the third output'
    );
    near(q3.z, 1100, 0.01, 'third output z: the axis of the mixer');
    // the point is on the end of the stub the generator draws
    const st3 = bnd(m1, '3-й выход SmartBox (заглушка)');
    near(st3.lo[0], q3.x - 8, 1.5, 'the stub of the third output ends at the point');
    ok(st3.lo[0] < -73, 'the stub comes out of the box on the left');
    // the points do not depend on the model being loaded
    libModelInject(ID, null);
    ok(
      JSON.stringify(portsOf(e).map(q => [q.x, q.y, q.z])) === JSON.stringify(ps.map(q => [q.x, q.y, q.z])),
      'ports without the model: the same'
    );
    libModelInject(ID, dec);
    // a free third output is not a defect: connect the two inlets with pipes, the check stays silent
    const hv = g.find(q => q.s === 'hvs'),
      gv = g.find(q => q.s === 'gvs');
    for (const q of [hv, gv])
      addEnt({
        type: 'pipe',
        sys: q.s,
        d: 20,
        mat: 'PPR PN20 армированный',
        pts: [P(q.p.x, q.p.y), P(q.p.x, q.p.y + 600)],
        z: q.z,
        layer: 'Сантехника'
      });
    documentState.docVer++;
    const msgs = () => (validate() || []).filter(i => i.id === e.id).map(i => i.msg);
    ok(!msgs().some(m => /Не подключено/.test(m)), 'free third output: no «Не подключено»: ' + msgs().join('|'));
    // the other free output of a set (the inlet) is still reported
    S.ents = S.ents.filter(x => x.type !== 'pipe' || x.sys !== 'gvs');
    documentState.docVer++;
    ok(
      msgs().some(m => /Не подключено: Т3/.test(m)),
      'a free inlet is reported'
    );
    // --- 5. the spec and the project data
    const rows = [];
    XT.fix.spec(e, (s_, k, init) => rows.push([k, init && init.name]));
    const row = FIXK.shsys.spec(e);
    ok(
      row.length === 1 &&
        row[0][0] === 'shs:smartcontrol-3' &&
        /SmartControl/.test(row[0][1]) &&
        /уточнить/.test(row[0][1]),
      'spec row: ' + JSON.stringify(row)
    );
    const js = JSON.stringify(e);
    ok(
      js.includes('"v":"smartcontrol-3"') && js.includes('grohe-smartbox-sets'),
      'the project keeps the ids of the set and the variant'
    );
    ok(js.length < 700 && !/material1|kmb|pos|Float32/.test(js), 'no geometry in the project: ' + js.length);
    // the info panel lists the set and the third output
    ok(/SmartBox/.test(JSON.stringify(FIXK.shsys.info(e))), 'info of the set');
    // --- 6. the body in the wall: the niche takes the depth of the model; the existing check «wall-niches» reports a thin wall
    const issues = th => {
      mkWall(th);
      const x = mk({ z: 1100 });
      const ns = wallNiches(S.ents.find(q => q.type === 'wall')).filter(n => n.id === x.id);
      return { x, ns, msgs: (validate() || []).filter(i => i.id === x.id).map(i => i.lvl + ':' + i.msg) };
    };
    let t = issues(200);
    ok(t.ns.length === 1 && t.ns[0].n === 'Ниша под Rapido SmartBox', 'niche of the body');
    near(t.ns[0].raw, 101.5, 0.2, 'niche depth is the depth of the model');
    near(t.ns[0].x1 - t.ns[0].x0, 146, 0.5, 'niche width is the box of the model');
    near(t.ns[0].z1 - t.ns[0].z0, 146, 0.5, 'niche height is the box of the model');
    near((t.ns[0].z0 + t.ns[0].z1) / 2, 1100, 0.5, 'niche centre: the axis of the mixer');
    ok(!t.msgs.some(m => /Ниша под Rapido/.test(m)), 'a 200 mm wall: no complaint: ' + t.msgs.join('|'));
    t = issues(120);
    ok(
      t.msgs.some(m => /Ниша под Rapido SmartBox: за корпусом остаётся 19 мм/.test(m)),
      '120 mm wall: warning: ' + t.msgs.join('|')
    );
    t = issues(100);
    ok(
      t.msgs.some(m => /Ниша под Rapido SmartBox: корпус глубже стены \(102 мм при толщине 100 мм\)/.test(m)),
      '100 mm wall: too thin: ' + t.msgs.join('|')
    );
    // --- 7. the finish of the wall (tiles): the plate stands on the finished surface, the body keeps its 101.5 mm from it
    mkWall(200);
    const wl = S.ents.find(q => q.type === 'wall'),
      wiL = wallInfo(wl);
    const ef = mk({ z: 1100 });
    const sideF = dot(sub(ef.p, wl.a), wiL.n) >= 0 ? 1 : -1;
    ok(shsGeo(ef).ft === 0, 'no finish: ft = 0');
    wl.zones = [
      newZone({ w: wl, wi: wiL, side: sideF }, 500, 3500, 0, 2400, {
        k: 'tile',
        col: '#ddd',
        joint: 'tile',
        mount: 'surface'
      })
    ];
    documentState.docVer++;
    const gf = shsGeo(ef);
    const want = faceFinishAt(wl, sideF, 2000, 1100).th;
    ok(want > 5 && gf.ft === want, 'finish thickness of the tile zone: ' + gf.ft + ' vs ' + want);
    const mf = build(ef);
    const pf = bnd(mf, 'Накладная термостата');
    near(pf.lo[1], gf.ft, 0.2, 'the plate stands on the finished surface');
    near(
      bnd(mf, 'Rapido SmartBox (скрытая часть)').lo[1],
      gf.ft - 101.5,
      0.2,
      'the body is 101.5 mm deep from the finished surface'
    );
    const nf = wallNiches(wl).find(n => n.id === ef.id);
    near(nf.raw, 101.5 - gf.ft, 0.2, 'niche depth from the structural face');
    wl.zones = [];
    documentState.docVer++;
    near(bnd(build(ef), 'Накладная термостата').lo[1], 0, 0.2, 'finish removed: the plate on the face again');
    // the other sets keep the generic body (190 × 230 × 100)
    const ee = mk({ v: '34872000', z: 1100 }, 900);
    const g2 = shsGeo(ee);
    ok(
      g2.bx.hw === 95 && g2.bx.lo === -115 && g2.bx.hi === 115 && g2.bx.depth === 100 && !g2.bx.model,
      'the other sets: the generic body'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
