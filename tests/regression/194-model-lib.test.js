// Library of manufacturer models (tools/models.js, blocks/catalog/model-lib.js, TECE 9300000 in plumbing/sanitary-lib.js):
// the baker gives a .kmb ≤ 0.6 MB whose decoding returns the box of the OBJ (±1 mm) and the cleaned triangles; the loader is lazy, cached,
// emits 'libmodel' and stays silent (one console message) on a failed load; the installation takes the model aligned by its drain Ø90,
// the connection points match instPorts, «вниз» uses the bend and the Ø110 stub of the model, «влево» / «вправо» the generator's bend,
// the water inlet is mirrored for «справа»; the telescopic legs (model.json «legs»): the feet of the model always stand on the base (the top of
// the screed of the floor build-up, the top of the slab without a screed) while the frame goes up with the seat height, a gap larger than
// the overlap of the tube is filled by the generator with a tube of the same section, a length outside the travel 0–200 is a check warning;
// the procedural installation (GROHE) has the same feet; the model is drawn at every distance (no far LOD), there is no «Графика» choice
// and the old cfg.gfx is ignored; without the model (while it loads) the factory graphics is built, a project keeps only the id.
(async () => {
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll();
    ok(built.models.length >= 1, 'no models baked');
    const mod = built.models.find(m => m.id === 'tece-9300000');
    ok(mod, 'tece-9300000 is not baked');
    // --- 1. the baker
    ok(mod.file.length <= 600 * 1024, 'kmb is larger than 0.6 MB: ' + mod.file.length);
    console.log('kmb', mod.file.length, 'bytes (raw', mod.raw, '), tris', mod.header.tris);
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const dec = kmbDecode(ab(mod.rawBuf));
    let nt = 0;
    const lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9];
    for (const id in dec.parts)
      for (const c of dec.parts[id]) {
        nt += c.i.length / 3;
        const seen = new Set();
        for (let t = 0; t < c.i.length; t += 3) {
          const a = [...c.v.subarray(c.i[t] * 3, c.i[t] * 3 + 3)],
            b = [...c.v.subarray(c.i[t + 1] * 3, c.i[t + 1] * 3 + 3)],
            d = [...c.v.subarray(c.i[t + 2] * 3, c.i[t + 2] * 3 + 3)];
          const cr = [
            (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]),
            (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]),
            (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])
          ];
          ok(Math.hypot(...cr) > 1e-4, 'degenerate triangle left in ' + id);
          const k = [c.i[t], c.i[t + 1], c.i[t + 2]].sort((x, y) => x - y).join();
          ok(!seen.has(k), 'duplicate triangle in ' + id);
          seen.add(k);
        }
        const vs = new Set();
        for (let k = 0; k < c.v.length; k += 3) {
          const s = c.v[k] + ',' + c.v[k + 1] + ',' + c.v[k + 2];
          ok(!vs.has(s), 'duplicate vertex in ' + id);
          vs.add(s);
          for (let q = 0; q < 3; q++) {
            lo[q] = Math.min(lo[q], c.v[k + q]);
            hi[q] = Math.max(hi[q], c.v[k + q]);
          }
        }
      }
    ok(nt === mod.header.tris, 'decoded triangles ' + nt + ' ≠ header ' + mod.header.tris);
    // the box of the OBJ in the axes of Контур (x, -y, z), independent parser
    const src = path.join(ROOT, 'models', 'src', 'plumbing', 'inst', 'tece-9300000', 'model.obj');
    const olo = [1e9, 1e9, 1e9],
      ohi = [-1e9, -1e9, -1e9];
    let ot = 0;
    for (const l of fs.readFileSync(src, 'utf8').split(/\r?\n/)) {
      if (l.startsWith('v ')) {
        const a = l.split(/\s+/);
        const p = [+a[1], -a[2], +a[3]];
        for (let q = 0; q < 3; q++) {
          olo[q] = Math.min(olo[q], p[q]);
          ohi[q] = Math.max(ohi[q], p[q]);
        }
      } else if (l.startsWith('f ')) ot++;
    }
    for (let q = 0; q < 3; q++) {
      near(lo[q], olo[q], 1, 'bbox min ' + q);
      near(hi[q], ohi[q], 1, 'bbox max ' + q);
    }
    ok(nt < ot * 1.05 && nt > ot * 0.8, 'cleaned triangles (the cut of the leg adds a few)' + nt + ' of ' + ot);
    const st = mod.header.stat;
    console.log('cleaning', JSON.stringify(st), 'tris', ot, '→', nt);
    ok(st.trisIn === ot && st.degenerate > 0, 'cleaning statistics');
    // the legs: the foot (plate + the lower stub of the tube) from the sole to the cut, the leg (the upper part of the tube) above the cut
    const zr = id => {
      let lo = 1e9,
        hi = -1e9;
      for (const c of dec.parts[id])
        for (let k = 2; k < c.v.length; k += 3) {
          lo = Math.min(lo, c.v[k]);
          hi = Math.max(hi, c.v[k]);
        }
      return [lo, hi];
    };
    const LG = mod.header.legs;
    ok(LG && LG.foot === 'foot' && LG.leg === 'leg' && !dec.parts.legs, 'legs: parts foot and leg in the header');
    near(zr('foot')[0], LG.sole, 0.2, 'the foot starts at the sole');
    near(zr('foot')[1], LG.footTop, 0.2, 'the foot is cut at footTop');
    near(zr('leg')[0], LG.footTop, 0.2, 'the leg starts at footTop');
    near(zr('leg')[1], 513, 0.2, 'the leg ends at the top of the tube');
    near(LG.overlap, LG.footTop - LG.frameBot, 0.01, 'overlap = footTop − frameBot');
    ok(LG.tubes.length === 2 && LG.travel[0] === 0 && LG.travel[1] === 200, 'legs: two tubes, the travel 0–200');
    // the section of a tube is the box of the upper part of the leg (the baker checks it too)
    for (const t of LG.tubes) {
      const lo = [1e9, 1e9],
        hi = [-1e9, -1e9];
      for (const c of dec.parts.leg)
        for (let k = 0; k < c.v.length; k += 3) {
          if (c.v[k] < t.x[0] - 6 || c.v[k] > t.x[1] + 6) continue;
          lo[0] = Math.min(lo[0], c.v[k]);
          hi[0] = Math.max(hi[0], c.v[k]);
          lo[1] = Math.min(lo[1], c.v[k + 1]);
          hi[1] = Math.max(hi[1], c.v[k + 1]);
        }
      near(lo[0], t.x[0], 0.3, 'tube section x0');
      near(hi[0], t.x[1], 0.3, 'tube section x1');
      near(lo[1], t.y[0], 0.3, 'tube section y0');
      near(hi[1], t.y[1], 0.3, 'tube section y1');
    }
    // --- 2. the database
    const info = libModelInfo('tece-9300000');
    ok(
      info && info.art === '9300000' && info.brand === 'TECE' && info.type === 'inst' && info.section === 'plumbing',
      'db record'
    );
    ok(libModelsOf('plumbing', 'inst', 'TECE').length >= 1, 'libModelsOf');
    ok(libModelDefault('plumbing', 'inst', 'TECE').id === 'tece-9300000', 'default model of the TECE brand');
    ok(SANDEF.tece === 'tece-9300000', 'SANDEF.tece');
    ok(SANDEF.inst === 'grohe-38340001', 'the default installation of the program is unchanged');
    ok(JSON.stringify(info).length < 3500, 'a record has no geometry');
    ok(
      info.legs && info.legs.footTop === LG.footTop && info.legs.tubes.length === 2,
      'db record: the legs of the model'
    );
    // --- 3. the loader: not loaded → null, a failed load is silent (one message) and not repeated
    const warns = [];
    const w0 = console.warn;
    console.warn = (...a) => warns.push(a.join(' '));
    libState.fetcher = () => Promise.reject(new Error('offline'));
    ok(libModel('tece-9300000') === null, 'null before the load');
    await libModelLoad('tece-9300000');
    ok(libModel('tece-9300000') === null && !libModelReady('tece-9300000'), 'still null after a failed load');
    await libModelLoad('tece-9300000');
    console.warn = w0;
    ok(warns.length === 1, 'one console message expected, got ' + warns.length);
    ok(libModel('nope') === null, 'unknown id');
    libState.err = {};
    // a gzip file is unpacked
    let fetched = 0,
      evs = 0;
    libState.fetcher = () => {
      fetched++;
      return Promise.resolve(ab(mod.file));
    };
    const off = bus.on('libmodel', d => {
      if (d.id === 'tece-9300000') evs++;
    });
    // --- 4. the installation without the model: the factory graphics, no errors
    S.ents.length = 0;
    S.wtypes = defaultWallTypes();
    documentState.docVer++;
    const kt = S.wtypes.find(t => t.kind === 'knauf');
    const th = computeType(kt).total;
    addEnt({ type: 'wall', a: P(0, 0), b: P(4000, 0), th, h: 2700, z: 0, wt: kt.id, layer: 'Стены' });
    const mk = (cfg, x = 1500) => {
      const e = addEnt({
        type: 'fix',
        kind: 'wcinst',
        p: P(x, -th / 2),
        rot: 0,
        cfg: { ...FIXK.wcinst.cfg(), mount: 'wall', box: false, reinf: 'off', inst: 'tece-9300000', ...cfg },
        layer: 'Сантехника'
      });
      return e;
    };
    const parts = e => {
      const mb = MB();
      FIXK.wcinst.build(mb, e);
      return mb.meshes();
    };
    const tris = m => m.pos.length / 9;
    const e0 = mk({ drainDir: 'down' });
    const k0 = XT.fix.k3(e0).join('|');
    const m0 = parts(e0);
    ok(
      m0.some(m => m.tag === 'Рама инсталляции'),
      'factory frame without the model'
    );
    ok(!m0.some(m => m.tag === 'Рама TECEprofil') && !m0.some(m => m.lod), 'no model parts and no LOD before the load');
    // the first call of buildInst started the load; wait for it
    await new Promise(r => setTimeout(r, 50));
    for (let i = 0; i < 20 && !libModelReady('tece-9300000'); i++) await new Promise(r => setTimeout(r, 50));
    ok(libModelReady('tece-9300000') && fetched === 1, 'lazy load started by the first build, once (' + fetched + ')');
    ok(evs === 1, 'event libmodel once');
    libModel('tece-9300000');
    libModel('tece-9300000');
    ok(fetched === 1, 'cached: no second download');
    ok(XT.fix.k3(e0).join('|') !== k0, 'the 3D key changes when the model is ready');
    off();
    // --- 5. with the model
    const bnd = (ms, tag, f) => {
      const o = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], n: 0 };
      for (const m of ms)
        if ((!tag || m.tag === tag) && (!f || f(m)))
          for (let i = 0; i < m.pos.length; i += 3) {
            o.n++;
            for (let q = 0; q < 3; q++) {
              o.lo[q] = Math.min(o.lo[q], m.pos[i + q]);
              o.hi[q] = Math.max(o.hi[q], m.pos[i + q]);
            }
          }
      return o;
    };
    const g0 = instGeo(e0);
    ok(
      SANLIB0.find(m => m.id === 'tece-9300000').legs === info.legs.travel[1],
      'the catalogue travel matches the model'
    );
    const m1 = parts(e0);
    ok(
      m1.some(m => m.tag === 'Рама TECEprofil' && !m.lod),
      'model frame at any distance (no LOD)'
    );
    ok(
      !m1.some(m => m.lod) && !m1.some(m => m.tag === 'Рама инсталляции'),
      'no far factory graphics, no near / far parts'
    );
    ok(
      m1.some(m => m.tag === 'Клавиша смыва' && !m.lod),
      'the plate is common for every graphics'
    );
    // sheets, sections and export (raw mode) get the model alone, without the far graphics
    sceneState.raw = true;
    let mRaw;
    try {
      mRaw = parts(e0);
    } finally {
      sceneState.raw = false;
    }
    ok(
      mRaw.some(m => m.tag === 'Рама TECEprofil') && !mRaw.some(m => m.tag === 'Рама инсталляции' || m.lod),
      'raw mode: the model alone'
    );
    ok(mRaw.length === m1.length, 'raw mode and the screen build the same meshes');
    // alignment: the drain Ø90 flange of the model (mat10) is on the drain axis and the face plane of the frame
    const fl = bnd(m1, 'Торец отвода Ø90');
    near((fl.lo[2] + fl.hi[2]) / 2, g0.drainZ, 1, 'drain flange z');
    near((fl.lo[0] + fl.hi[0]) / 2, 0, 1, 'drain flange x');
    near((fl.lo[1] + fl.hi[1]) / 2, g0.yF, 5, 'drain flange on the face plane');
    // the connection points are the points of the model (aligned)
    const pts = FIXK.wcinst.ports(e0);
    const kq = pts.find(q => q.s === 'k'),
      wq = pts.find(q => q.s === 'hvs');
    const sew = info.ports.find(p => p.id === 'sewer110'),
      inl = info.ports.find(p => p.id === 'inlet');
    near(kq.x, sew.p[0], 1, 'K port x');
    near(kq.y, g0.yF + sew.p[1], 1, 'K port y');
    near(kq.z, sew.p[2] + g0.dz, 1, 'K port z');
    near(wq.x, inl.p[0], 1, 'water port x (left)');
    near(wq.z, inl.p[2] + g0.dz, 1, 'water port z');
    const stub = bnd(m1, 'Отвод и смывная труба (PP)', m => !m.lod);
    near(stub.lo[2], kq.z, 1.5, 'the Ø110 stub of the model ends at the K port');
    ok(kq.d === 110 && wq.d === 20, 'diameters of the ports');
    // «вниз»: the bend and the stub of the model; «влево» / «вправо»: none, the generator's bend
    ok(stub.lo[2] < g0.drainZ - 200, 'down: the stub of the model goes under the floor level of the frame');
    ok(!m1.some(m => m.tag === 'Отвод канализации Ø90'), 'down: no generated horizontal bend');
    const eL = mk({ drainDir: 'left' }, 2500),
      eR = mk({ drainDir: 'right', inSide: 'right' }, 3500);
    const gL = instGeo(eL);
    const mL = parts(eL);
    const stubL = bnd(mL, 'Отвод и смывная труба (PP)', m => !m.lod);
    ok(stubL.lo[2] > gL.drainZ - 150, 'left: the bend of the model is removed');
    const hb = bnd(mL, 'Отвод канализации Ø90', m => !m.lod);
    ok(hb.n > 0 && hb.lo[0] < -gL.M.W / 2, 'left: the generated horizontal bend goes to the left');
    const mR = parts(eR);
    const hbR = bnd(mR, 'Отвод канализации Ø90', m => !m.lod);
    ok(hbR.n > 0 && hbR.hi[0] > gL.M.W / 2, 'right: the generated horizontal bend goes to the right');
    // the water inlet: left → x < 0, right → mirrored
    const inLeft = bnd(mL, 'Подвод воды R ½″ (латунь)', m => !m.lod),
      inRight = bnd(mR, 'Подвод воды R ½″ (латунь)', m => !m.lod);
    near(inLeft.lo[0], -235, 1, 'inlet left, x of the thread end');
    ok(inLeft.hi[0] < 0, 'inlet left is on the left');
    near(inRight.hi[0] - 1500 + 1500, 235, 1, 'inlet right is mirrored');
    ok(inRight.lo[0] > 0, 'inlet right is on the right');
    const pR = FIXK.wcinst.ports(eR).find(q => q.s === 'hvs');
    near(pR.x, 235, 1, 'water port x (right)');
    near(inRight.hi[0], pR.x, 1, 'the port of the mirrored inlet lies on its end');
    // the studs follow the step of the pan: 230 → shifted
    S.x.sanlib = [{ ...sanM('roca-meridian-w', 'wcw'), id: 't-pan230', bolt: 230 }];
    const e230 = mk({ pan: 't-pan230' }, 500);
    ok(
      instGeo(e230).bolt === 230 && instGeo(e230).M.bolts.includes(230),
      'the pan of 230 mm is supported by the module'
    );
    const nut0 = bnd(m1, 'Гайки M12', m => !m.lod),
      nut230 = bnd(parts(e230), 'Гайки M12', m => !m.lod);
    near(nut0.hi[0], 97, 1, 'nuts at the step 180');
    near(nut230.hi[0], 115 + 7, 1, 'the studs follow the step of the pan (230)');
    near(nut230.lo[0], -(115 + 7), 1, 'both studs move');
    S.x.sanlib = [];
    // --- 6. the telescopic legs: the feet stand on the base, the frame goes up with the seat height
    const FOOT = 'Опоры и шпильки M12',
      FRAME = 'Рама TECEprofil',
      TUBE = 'Ножки: добор трубки';
    const soleOf = ms => bnd(ms, FOOT).lo[2]; // the studs are higher than the plates: the lowest point of mat0 is the sole
    const frameOf = ms => bnd(ms, FRAME).lo[2];
    const L0 = info.legs;
    const warn = e => (validate() || []).filter(i => i.id === e.id && /Ножки инсталляции/.test(i.msg));
    const clearZones = () => {
      for (let i = S.ents.length - 1; i >= 0; i--) if (S.ents[i].type === 'floorz') S.ents.splice(i, 1);
      documentState.docVer++;
    };
    const zone = (pre, layers) =>
      addEnt({
        type: 'floorz',
        pts: [P(0, -600), P(4000, -600), P(4000, 2000), P(0, 2000)],
        pre,
        name: 'Ванная',
        ffl: 0,
        layers: layers || floorLayersOf(pre),
        slope: { mode: 'none' },
        layer: ensureLayer('Полы')
      });
    const place = (seat, x) => mk({ drainDir: 'down', seat }, x);
    // a) no floor zone: the base is the top of the slab
    clearZones();
    const eS4 = place(400, 800),
      eS8 = place(480, 1200);
    const slabTop = floorAt(eS4.p).slabTop;
    const gS4 = instGeo(eS4),
      gS8 = instGeo(eS8);
    near(gS4.base, slabTop, 0.01, 'no floor: the base is the top of the slab');
    ok(gS4.baseKind === 'плиты', 'no floor: the base is the slab');
    near(soleOf(parts(eS4)), slabTop, 0.1, 'no floor: the feet stand on the slab (400)');
    near(soleOf(parts(eS8)), slabTop, 0.1, 'no floor: the feet stand on the slab (480)');
    // b) a floor with a screed and a tile: the feet stand on the top of the screed, at both seat heights
    const zT = zone('tile');
    documentState.docVer++;
    const F = floorAt(eS4.p);
    ok(
      F.zone && F.scr > 0 && F.above > 0,
      'the build-up has a screed under a tile: screed ' + F.scr + ', over it ' + F.above
    );
    near(F.base, F.ffl - F.above, 0.01, 'base = the finished floor − the layers over the screed');
    ok(
      F.base > F.slabTop + 1 && F.base < F.ffl - 1,
      'the top of the screed is above the slab and below the finished floor'
    );
    const g4 = instGeo(eS4),
      g8 = instGeo(eS8);
    near(g4.base, F.base, 0.01, 'the item takes the top of the screed');
    ok(g4.baseKind === 'стяжки' && g8.base === g4.base, 'the same base at both seat heights');
    const m4 = parts(eS4),
      m8 = parts(eS8);
    console.log(
      'legs: slab',
      F.slabTop,
      'screed top',
      F.base,
      'finished',
      F.ffl,
      '| seat 400: frame',
      frameOf(m4),
      'legLen',
      g4.legLen,
      'gap',
      g4.legGap,
      '| seat 480: frame',
      frameOf(m8),
      'legLen',
      g8.legLen,
      'gap',
      g8.legGap,
      '| sole',
      soleOf(m4),
      soleOf(m8)
    );
    near(soleOf(m4), F.base, 0.1, 'seat 400: the feet stand on the screed');
    near(soleOf(m8), F.base, 0.1, 'seat 480: the feet stand on the screed too');
    near(frameOf(m4), L0.frameBot + g4.dz, 0.1, 'seat 400: the frame is at its own height');
    near(frameOf(m8) - frameOf(m4), 80, 0.1, 'seat 480: the frame goes up by 80, the feet stay');
    near(g4.legLen, L0.frameBot + g4.dz - F.base, 0.01, 'legLen: the frame bottom above the screed');
    near(g8.legLen - g4.legLen, 80, 0.01, 'legLen grows with the seat');
    // the connection points follow the module at seat 480 too: K Ø110 on the end of the stub of the model, water on the thread end
    for (const [ee, gg, mm] of [
      [eS4, g4, m4],
      [eS8, g8, m8]
    ]) {
      const pp = FIXK.wcinst.ports(ee),
        kq2 = pp.find(q => q.s === 'k'),
        wq2 = pp.find(q => q.s === 'hvs');
      const stub2 = bnd(mm, 'Отвод и смывная труба (PP)'),
        inl2 = bnd(mm, 'Подвод воды R ½″ (латунь)');
      near(kq2.z, -65.4 + gg.dz, 1.5, 'K port z = the end of the stub of the model + dz (seat ' + ee.cfg.seat + ')');
      near(kq2.z, stub2.lo[2], 1.5, 'K port is on the end of the stub (seat ' + ee.cfg.seat + ')');
      near(wq2.z, info.ports.find(p => p.id === 'inlet').p[2] + gg.dz, 0.01, 'water port z (seat ' + ee.cfg.seat + ')');
      near(wq2.x, inl2.lo[0], 1, 'water port is on the end of the inlet (seat ' + ee.cfg.seat + ')');
    }
    // c) the gap between the foot and the frame: up to the overlap of the tube nothing is added, more — a tube of the model's section
    ok(
      g4.legGap <= L0.overlap && !m4.some(m => m.tag === TUBE),
      'a small gap (≤ overlap ' + L0.overlap + '): no extra tube, gap ' + g4.legGap
    );
    ok(g8.legGap > L0.overlap && m8.some(m => m.tag === TUBE), 'a large gap: the tube is added, gap ' + g8.legGap);
    const tb = bnd(m8, TUBE);
    near(tb.lo[2], L0.footTop + F.base - L0.sole, 0.1, 'the added tube starts at the top of the foot');
    near(tb.hi[2], L0.footTop + g8.dz, 0.1, 'the added tube ends at the leg that rides with the frame');
    near(tb.lo[0], L0.tubes[0].x[0], 0.1, 'the added tube has the section of the tube of the model: x0');
    near(tb.hi[0], L0.tubes[1].x[1], 0.1, 'the added tube has the section of the tube of the model: x1');
    near(tb.lo[1], g8.yF + L0.tubes[0].y[0], 0.1, 'the added tube has the section of the tube of the model: y0');
    near(tb.hi[1], g8.yF + L0.tubes[0].y[1], 0.1, 'the added tube has the section of the tube of the model: y1');
    // the whole leg is continuous: the foot top, the tube, the leg (the surfaces meet)
    const footB = bnd(m8, FOOT, m => true);
    ok(footB.hi[2] >= tb.hi[2] - 1, 'the tube of the leg goes up into the frame');
    // d) the travel: outside 0–200 the checks warn with the needed length
    documentState.docVer++;
    const okLen = g4.legLen >= L0.travel[0] && g4.legLen <= L0.travel[1];
    ok(
      okLen && warn(eS4).length === 0 && warn(eS8).length === 0,
      'the legs are inside the travel: no warning (' + g4.legLen + ', ' + g8.legLen + ')'
    );
    const eHi = place(400 + (L0.travel[1] - g4.legLen) + 30, 1600);
    documentState.docVer++;
    ok(instGeo(eHi).legLen > L0.travel[1] && warn(eHi).length === 1, 'a long leg: the warning');
    ok(
      new RegExp(`Ножки инсталляции 9300000: нужно ${Math.round(instGeo(eHi).legLen)} мм, ход 0–200 мм`).test(
        warn(eHi)[0].msg
      ),
      'the warning says the needed length and the travel: ' + warn(eHi)[0].msg
    );
    const eLo = place(400 - (g4.legLen + 30), 2000);
    documentState.docVer++;
    ok(instGeo(eLo).legLen < 0 && warn(eLo).length === 1, 'a negative leg: the warning');
    ok(
      FIXK.wcinst.panel(eHi).some(r => r[0] === 'Ножки инсталляции' && /нужно .* ход 0–200 .*вне хода/.test(r[1])),
      'the panel shows the needed length, the travel and the warning'
    );
    ok(
      FIXK.wcinst
        .panel(eS4)
        .some(r => r[0] === 'Ножки инсталляции' && /верху стяжки/.test(r[1]) && !/вне хода/.test(r[1])),
      'the panel: on the top of the screed'
    );
    // e) a floor without a screed: the base is the top of the slab again
    S.ents.splice(S.ents.indexOf(zT), 1);
    const zN = zone('tile', [
      { k: 'glue', th: 5 },
      { k: 'tile', th: 10 }
    ]);
    documentState.docVer++;
    const gN = instGeo(eS4);
    near(gN.base, floorAt(eS4.p).slabTop, 0.01, 'no screed in the build-up: the base is the top of the slab');
    ok(gN.baseKind === 'плиты', 'no screed: the slab');
    near(soleOf(parts(eS4)), floorAt(eS4.p).slabTop, 0.1, 'no screed: the feet stand on the slab');
    S.ents.splice(S.ents.indexOf(zN), 1);
    // f) the procedural installation (no model, GROHE): the same feet on the screed, the frame keeps its height
    const eG = addEnt({
      type: 'fix',
      kind: 'wcinst',
      p: P(2800, -th / 2),
      rot: 0,
      cfg: { ...FIXK.wcinst.cfg(), inst: 'grohe-rapid-sl-082', mount: 'wall', box: false, reinf: 'off', drainDir: 'down' },
      layer: 'Сантехника'
    });
    // the GROHE 1,13 m record has its model since 2026-12-05 (test 870); the 0,82 m record has none and keeps the generator's graphics
    ok(!instGeo(eG).model, 'GROHE 0,82: no model');
    const feetOf = ms => bnd(ms, 'Регулируемые ножки').lo[2];
    const frameG = ms => bnd(ms, 'Рама инсталляции').lo[2];
    clearZones();
    const mG0 = parts(eG);
    const zG = zone('wet');
    documentState.docVer++;
    const FG = floorAt(eG.p);
    ok(FG.base > FG.slabTop + 1, 'GROHE: the zone has a screed');
    const mG1 = parts(eG);
    near(feetOf(mG0), floorAt(eG.p).slabTop, 0.1, 'GROHE without a zone: the feet stand on the slab');
    clearZones();
    near(feetOf(mG0), instGeo(eG).base, 0.1, 'GROHE: the feet stand on the base');
    zone('wet');
    documentState.docVer++;
    near(feetOf(mG1), FG.base, 0.1, 'GROHE with a screed: the feet stand on the top of the screed');
    near(frameG(mG1), frameG(mG0), 0.01, 'GROHE: the frame keeps its height');
    ok(
      !bnd(mG1, 'Регулируемые ножки').n || feetOf(mG1) !== feetOf(mG0) || FG.base === FG.slabTop,
      'GROHE: the feet moved with the base'
    );
    clearZones();
    // g) an old project with cfg.gfx = 'factory': the model is drawn, the field is not read
    const eF = mk({ gfx: 'factory' }, 3200);
    const mF = parts(eF);
    ok(
      mF.some(m => m.tag === 'Рама TECEprofil') && !mF.some(m => m.tag === 'Рама инсталляции') && !mF.some(m => m.lod),
      'cfg.gfx = factory: the model all the same'
    );
    // the project keeps only the id
    const js = JSON.stringify(e0);
    ok(js.includes('"inst":"tece-9300000"') && js.length < 600, 'the project keeps the id only: ' + js.length);
    ok(
      !('gfx' in FIXK.wcinst.cfg()) && FIXK.wcinst.cfg().inst === 'grohe-38340001',
      'the default cfg of new items is unchanged'
    );
    // the old items: not touched
    const eOld = addEnt({
      type: 'fix',
      kind: 'wcinst',
      p: P(1000, -th / 2),
      rot: 0,
      cfg: { mount: 'wall' },
      layer: 'Сантехника'
    });
    ok(
      instOf(eOld).id === 'grohe-38340001' && instGeo(eOld).model === 'grohe-rapid-sl-113',
      'an old item without cfg.inst gets the default record, which now has the model of the maker'
    );
    // the specification
    const sp = FIXK.wcinst.spec(e0);
    ok(
      sp.some(r => r[0] === 'si:tece-9300000' && /TECEprofil 9300000/.test(r[1]) && /1120/.test(r[1])),
      'spec of the installation 9300000: ' + JSON.stringify(sp[0])
    );
    ok(
      sp.some(r => /Клавиша смыва/.test(r[1])),
      'spec: the plate'
    );
    // the panel has no choice of the graphics
    const pn = FIXK.wcinst.panel(e0);
    ok(!pn.some(r => r[1] === 'cfg.gfx' || r[0] === 'Графика'), 'panel: no choice of the graphics');
    ok(
      pn.some(r => r[0] === 'Ножки инсталляции'),
      'panel: the legs row'
    );
    ok(!/gfx|factory/.test(JSON.stringify(FIXK.wcinst.cfg())), 'the default cfg has no graphics field');
    ok(
      !sanAll('inst').some(m => m.id === 'tece-9300302'),
      'the record 9300302 (no model of the maker) is out of the catalog'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
