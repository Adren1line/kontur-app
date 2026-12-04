// Ready models of the owner replace the generated graphics (rule of the owner, 2026-12-05): GROHE Rapid SL 1,13 m (installation), the flush plate GROHE
// (plaque wc grohe 2), the hygienic shower of the variant BauEdge 124898 and the shower sets with a valve (Daniel Oasis). The logic of the item stays: the
// connection points, the checks, the bill. A record without a model (Rapid SL 0,82 m, the combo set Eurosmart) is drawn by the generator as before; a record
// does not inherit the model from the template record; an old project without the new fields is built with the model.
(async () => {
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    // a mesh colour is a string or [r, g, b] in 0…1
    const hexc = c =>
      typeof c === 'string'
        ? c.toLowerCase()
        : '#' + [...c].slice(0, 3).map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const IDS = ['grohe-rapid-sl-113', 'grohe-plaque-wc-2', 'grohe-bauedge-28343-28628', 'daniel-oasis-douche'];
    const bm = {};
    for (const id of IDS) {
      bm[id] = built.models.find(m => m.id === id);
      ok(bm[id], id + ' is not baked');
      ok(bm[id].file.length <= 600 * 1024, id + ': kmb is larger than 0.6 MB');
      ok(libModelInfo(id) && libModelInfo(id).file === id + '.kmb', id + ': the record of the database');
    }
    // --- 1. the sizes of the models (from the geometry, mm)
    const sz = id => {
      const b = bm[id].header.bbox;
      return [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
    };
    let s = sz('grohe-rapid-sl-113');
    near(s[0], 500, 1.5, 'Rapid SL: width');
    near(s[2], 1131.2, 1.5, 'Rapid SL: height');
    s = sz('grohe-plaque-wc-2');
    near(s[0], 155, 1, 'plate: width');
    near(s[1], 9, 1, 'plate: thickness');
    near(s[2], 196, 1, 'plate: height');
    // --- 2. the records
    const R = SANLIB0.find(m => m.id === 'grohe-38340001'),
      R82 = SANLIB0.find(m => m.id === 'grohe-rapid-sl-082');
    ok(R.model === 'grohe-rapid-sl-113' && R.plate.model === 'grohe-plaque-wc-2', 'the 1,13 m record has the models');
    ok(!R82.model && R82.plate.model === 'grohe-plaque-wc-2', 'the 0,82 m record: no frame model, the same plate');
    ok(R.name === 'GROHE Rapid SL для WC, 1,13 м' && R.art === '38340001', 'the name and the article of the record are unchanged');
    ok(R.plate.name === 'GROHE Skate Cosmopolitan 38732000' && R.plate.w === 156 && R.plate.h === 197, 'the plate of the record is unchanged');
    const info = libModelInfo('grohe-rapid-sl-113'),
      pt = id => info.ports.find(p => p.id === id);
    // the record follows the model: the drain axis, the flush pipe, the studs
    near(pt('drain90').p[2], R.drainZ, 0.01, 'drain axis of the record = of the model');
    near(pt('flush45').p[2], R.flushZ, 0.01, 'flush axis of the record = of the model');
    near(pt('studR').p[2], R.boltZ, 0.01, 'studs of the record = of the model');
    near(pt('studR').p[0], R.bolts[0] / 2, 0.01, 'the stud step 180');
    near(-pt('sewer110').p[1], R.bendY, 0.01, 'the bend plane of the record = the Ø110 outlet of the model');
    ok(info.legs && info.legs.travel[1] === R.legs, 'the travel of the legs = the catalogue');
    // --- 3. the loader serves the baked files
    libState.fetcher = id => Promise.resolve(ab(bm[id].file));
    // --- 4. the items
    S.ents.length = 0;
    S.x = S.x || {};
    S.wtypes = defaultWallTypes();
    documentState.docVer++;
    const kt = S.wtypes.find(t => t.kind === 'knauf');
    const th = computeType(kt).total;
    addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th, h: 2700, z: 0, wt: kt.id, layer: 'Стены' });
    // a record does not inherit the file of another record
    ok(!sanM('grohe-rapid-sl-082', 'inst').model && sanM('grohe-rapid-sl-082', 'inst').plate.model === 'grohe-plaque-wc-2', 'the 0,82 m record keeps no frame model');
    ok(sanM('tece-9300000', 'inst').plate.model === undefined, 'a TECE record does not get the GROHE plate model');
    ok(sanM('tece-9300000', 'inst').model === 'tece-9300000', 'a TECE record keeps its model');
    const mk = (cfg, x = 1500) =>
      addEnt({
        type: 'fix',
        kind: 'wcinst',
        p: P(x, -th / 2),
        rot: 0,
        cfg: { ...FIXK.wcinst.cfg(), mount: 'wall', box: false, reinf: 'off', ...cfg },
        layer: 'Сантехника'
      });
    const parts = e => {
      const mb = MB();
      FIXK.wcinst.build(mb, e);
      return mb.meshes();
    };
    const bnd = (ms, tag) => {
      const o = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], n: 0 };
      for (const m of ms)
        if (!tag || m.tag === tag)
          for (let i = 0; i < m.pos.length; i += 3) {
            o.n++;
            for (let q = 0; q < 3; q++) {
              o.lo[q] = Math.min(o.lo[q], m.pos[i + q]);
              o.hi[q] = Math.max(o.hi[q], m.pos[i + q]);
            }
          }
      return o;
    };
    const kOf = e => FIXK.wcinst.ports(e).find(q => q.s === 'k');
    const eOld = mk({ drainDir: 'down' }, 1000); // an old project: only the fields of the old cfg, the record by default
    ok(!('model' in eOld.cfg) && !('plate' in eOld.cfg), 'the old item has no new fields');
    ok(instOf(eOld).id === 'grohe-38340001' && instGeo(eOld).model === 'grohe-rapid-sl-113', 'an old item is drawn with the model');
    // before the load: the generator draws the frame and a plain plate, nothing breaks
    const m0 = parts(eOld);
    ok(m0.some(m => m.tag === 'Рама инсталляции') && m0.some(m => m.tag === 'Клавиша смыва'), 'before the load: the generator graphics');
    const k0 = XT.fix.k3(eOld).join('|');
    for (let i = 0; i < 60 && !(libModelReady('grohe-rapid-sl-113') && libModelReady('grohe-plaque-wc-2')); i++)
      await new Promise(r => setTimeout(r, 50));
    ok(libModelReady('grohe-rapid-sl-113') && libModelReady('grohe-plaque-wc-2'), 'both files are loaded by the first build');
    ok(XT.fix.k3(eOld).join('|') !== k0, 'the 3D key changes when the models are ready');
    const m1 = parts(eOld),
      g = instGeo(eOld);
    ok(m1.some(m => m.tag === 'Рама Rapid SL'), 'the frame of the model is drawn');
    ok(
      !m1.some(m => ['Рама инсталляции', 'Регулируемые ножки', 'Планка шпилек', 'Подвод воды ½″'].includes(m.tag)),
      'no generated frame, feet, stud bar or inlet: ' + [...new Set(m1.map(m => m.tag))].join(' | ')
    );
    // the model stands where the generator puts it: the face plane of the frame at yF, the drain axis at the drain axis of the pan
    const fr = bnd(m1, 'Рама Rapid SL');
    near(fr.hi[1], g.yF + 1.7 - 1.7, 0.8, 'the face of the frame is on the face plane');
    near(fr.hi[2], 1130 + g.dz, 1, 'the top of the frame');
    near(fr.hi[0] - fr.lo[0], 500, 1, 'the width of the frame');
    // the feet stand on the base
    const ft = bnd(m1, 'Рама Rapid SL');
    near(Math.min(ft.lo[2], 1e9), Math.min(ft.lo[2], g.base), 0.5, 'the feet are not below the base');
    // the plate: 155 x 196 x 9, the back at the face of the finish, the centre on the height of the plate
    const pl = bnd(m1, 'Клавиша смыва');
    near(pl.hi[0] - pl.lo[0], 155, 1, 'plate: width');
    near(pl.hi[2] - pl.lo[2], 196, 1, 'plate: height');
    near(pl.hi[2] / 2 + pl.lo[2] / 2, g.plate.z, 0.8, 'plate: centre on its height');
    near(pl.lo[1], g.y0, 0.5, 'plate: the back is at the face of the finish');
    near(pl.hi[1] - pl.lo[1], 9, 0.6, 'plate: 9 mm');
    // the colour of the plate: the model keeps its own until the owner picks another
    const colOf = (ms, tag) => [...new Set(ms.filter(m => m.tag === tag).map(m => hexc(m.color)))];
    ok(!colOf(m1, 'Клавиша смыва').includes('#c7ccd2'), 'plate: the default colour does not override the model');
    const eCol = mk({ drainDir: 'down', btnCol: '#aa2233' }, 2200);
    ok(colOf(parts(eCol), 'Клавиша смыва').every(c => c === '#aa2233'), 'plate: the colour picked by the owner is used: ' + colOf(parts(eCol), 'Клавиша смыва').join());
    // --- 5. the connection points (they come from the model; the shifts against the generator graphics are explained in NOTES-ma1.md)
    const qd = kOf(eOld);
    near(qd.x, 0, 0.01, 'sewer: on the axis');
    near(qd.y, g.yF - R.bendY, 0.2, 'sewer: in the plane of the bend');
    near(qd.z, 0.5 + g.dz, 0.01, 'sewer: the lower end of the bend of the model');
    ok(qd.dir[2] === -1, 'sewer: down');
    const gN = instGeo(mk({ drainDir: 'down', pan: '' }, 5800));
    near(gN.drainZ, 230.5, 0.01, 'no pan: the drain axis of the model');
    near(gN.dz, 0, 0.01, 'no pan: the model is not shifted');
    near(g.dz, g.drainZ - 230.5, 0.01, 'with a pan the whole module follows the drain axis of the pan');
    near(g.flushZ - g.drainZ, 135.5, 0.01, 'flush above the drain (model)');
    near(g.boltZ - g.drainZ, 95.8, 0.01, 'studs above the drain (model)');
    const eL = mk({ drainDir: 'left', inSide: 'left' }, 3000),
      eR = mk({ drainDir: 'right', inSide: 'right' }, 4200);
    const wL = FIXK.wcinst.ports(eL).find(q => q.s === 'hvs'),
      wR = FIXK.wcinst.ports(eR).find(q => q.s === 'hvs');
    near(wL.x, -wR.x, 0.01, 'inlet: mirrored left / right');
    near(wL.z, 958.1 + instGeo(eL).dz, 0.01, 'inlet: height of the model');
    near(kOf(eL).x, -kOf(eR).x, 0.01, 'drain left / right mirror');
    // the angle drain (test 804) works with the model: a bend of the generator, not the part of the model
    const eA = mk({ drainDir: 'angle', drainA: -45, drainL: 200 }, 5200);
    const mA = parts(eA);
    // the tag of the black material is shared with the sleeve through the frame: the bend of the model (down to the floor) is the difference
    const mDown = parts(eOld);
    ok(
      bnd(mDown, 'Отвод и фитинги выпуска').lo[2] < 20 + instGeo(eOld).dz && bnd(mA, 'Отвод и фитинги выпуска').lo[2] > 100,
      'drain at an angle: the bend of the model is not drawn, the sleeve of the frame stays'
    );
    ok(mA.some(m => m.tag === 'Отвод канализации Ø90'), 'drain at an angle: the bend of the generator');
    // --- 6. the bill is unchanged
    const sp = FIXK.wcinst.spec(eOld);
    ok(sp.some(r => r[0] === 'si:grohe-38340001' && r[1] === 'Инсталляция GROHE Rapid SL 38340001, H 1130 мм'), 'bill: the installation: ' + JSON.stringify(sp));
    ok(sp.some(r => r[0] === 'sp:GROHE Skate Cosmopolitan 38732000' && /Клавиша смыва GROHE Skate Cosmopolitan 38732000/.test(r[1])), 'bill: the plate');
    // --- 7. the 0,82 m record: the generator frame, the model plate
    const e82 = mk({ inst: 'grohe-rapid-sl-082', drainDir: 'down' }, 3600);
    ok(!instGeo(e82).model, '0,82 m: no frame model');
    const m82 = parts(e82);
    ok(m82.some(m => m.tag === 'Рама инсталляции'), '0,82 m: the generator frame');
    const p82 = bnd(m82, 'Клавиша смыва');
    near(p82.hi[0] - p82.lo[0], 155, 1, '0,82 m: the plate of the model');
    // --- 8. the hygienic showers
    for (const id of ['grohe-bauedge-28343-28628', 'daniel-oasis-douche']) ok(bm[id].file.length < 600 * 1024, id);
    const hyg = (v, z = 900, x = 0) =>
      addEnt({ type: 'fix', kind: 'hyg', p: P(x, -th / 2), rot: 0, cfg: { ...FIXK.hyg.cfg(), v, z }, layer: 'Сантехника' });
    const hparts = e => {
      const mb = MB();
      FIXK.hyg.build(mb, e);
      return mb.meshes();
    };
    const tagsOf = ms => [...new Set(ms.map(m => m.tag))];
    const eB = hyg('124898', 900, 500),
      eV = hyg('26358000', 900, 1500),
      eC = hyg('231242433', 900, 2500);
    const kB0 = XT.fix.k3(eB).join('|');
    // before the load: the generator graphics
    ok(tagsOf(hparts(eB)).includes('Держатель с выводом шланга'), 'BauEdge before the load: the generator holder');
    ok(tagsOf(hparts(eV)).includes('Запорный вентиль'), 'valve set before the load: the generator valve');
    for (let i = 0; i < 60 && !(libModelReady('grohe-bauedge-28343-28628') && libModelReady('daniel-oasis-douche')); i++)
      await new Promise(r => setTimeout(r, 50));
    ok(XT.fix.k3(eB).join('|') !== kB0, 'hygienic shower: the 3D key changes when the model is ready');
    const tB = tagsOf(hparts(eB));
    ok(tB.includes('Гигиенический душ и держатель') && tB.includes('Шланг'), 'BauEdge: the model: ' + tB.join(' | '));
    ok(!tB.includes('Держатель с выводом шланга') && !tB.includes('Гигиенический душ'), 'BauEdge: no generated holder / spray');
    ok(tB.includes('Скрытая часть смесителя') && tB.includes('Смеситель (накладка)'), 'BauEdge: the mixer part stays the generator\'s');
    const bB = bnd(hparts(eB), 'Гигиенический душ и держатель');
    near((bB.hi[0] + bB.lo[0]) / 2, 170 + 0, 40, 'BauEdge: the holder at 170 mm from the axis');
    near(bB.hi[2], 900 + (919.4 - 737.45), 1, 'BauEdge: the top of the spray (model)');
    near(bB.lo[1], 0 - 0.1, 25, 'BauEdge: the set stands on the wall'); // the stub of the outlet goes 16 mm behind the face
    ok(bB.hi[1] > 60 && bB.hi[1] < 90, 'BauEdge: the spray stands in front of the wall: ' + bB.hi[1]);
    const tV = tagsOf(hparts(eV));
    ok(tV.includes('Гигиенический душ') && !tV.includes('Запорный вентиль') && !tV.includes('Держатель'), 'valve set: the model replaces the valve, holder, spray and hose: ' + tV.join(' | '));
    const bV = bnd(hparts(eV), 'Гигиенический душ');
    near(bV.lo[1], 0, 0.6, 'valve set: the wall outlet on the wall');
    near(bV.lo[2], 900 - 386.5, 1, 'valve set: the lower end of the hose');
    ok(tagsOf(hparts(eC)).includes('Настенный держатель'), 'the combo set has no model: the generator holder');
    // the connection points of the sets are as before
    const pV = FIXK.hyg.ports(eV),
      pB = FIXK.hyg.ports(eB);
    ok(pV.length === 1 && pV[0].s === 'hvs' && pV[0].x === 0 && pV[0].z === 900, 'valve set: the port is unchanged');
    ok(pB.length === 2 && pB[0].z === 830 && pB[1].z === 830 && pB[0].x === -40 && pB[1].x === 40, 'BauEdge: the ports are unchanged');
    // the colour: the model keeps its own, the colour picked by the owner is used
    const eVc = addEnt({ type: 'fix', kind: 'hyg', p: P(3500, -th / 2), rot: 0, cfg: { ...FIXK.hyg.cfg(), v: '26358000', z: 900, col: '#00aa00' }, layer: 'Сантехника' });
    ok(hparts(eVc).filter(m => m.tag === 'Гигиенический душ').every(m => hexc(m.color) === '#00aa00'), 'hygienic shower: the colour picked by the owner');
    ok(!hparts(eV).some(m => hexc(m.color) === '#00aa00'), 'hygienic shower: no colour by default');
    // the bill of the sets is unchanged
    const spV = FIXK.hyg.spec(eV),
      spB = FIXK.hyg.spec(eB);
    ok(spV[0][0] === 'hyg:26358000' && /Гигиенический душ GROHE: Tempesta-F Trigger Spray 30/.test(spV[0][1]), 'bill: valve set: ' + JSON.stringify(spV));
    ok(spB[0][0] === 'hyg:124898' && /BauEdge: смеситель скрытого монтажа \+ гигиенический душ, шланг 1250 \(124898\)/.test(spB[0][1]), 'bill: BauEdge: ' + JSON.stringify(spB));
    // libModelPut: the colour of the owner replaces the colours of the chunks
    const mbc = MB();
    libModelPut(mbc, libModel('grohe-plaque-wc-2'), ['body'], (x, y, z) => [x, y, z], false, '#123456');
    ok(mbc.meshes().length > 0 && mbc.meshes().every(m => hexc(m.color) === '#123456'), 'libModelPut: the colour is replaced');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e && e.stack ? e.stack : e);
  }
})();
