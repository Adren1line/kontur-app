// sp1: the spots are models of the library (models/src/electrical/spot, tools/sc-spots.py): the recessed one with two spring clamps, the surface cylinder, the housing of the hidden
// one for a stretch ceiling. Data of the records and the parts, the sizes of the sources, the limits of triangles by the stage; the clamps lie on the top of the sheet (1 and 2
// layers) and never go into it; a spot next to a profile is turned (the document is not changed), a spot in a corner of two profiles gets the remark; the framing of a hole that
// cuts a profile stays and the clamps keep clear of its lintels; the options of the element move the zones without distorting the clamps; an old project is not changed; the
// plaster light (lspotG, made by the owner) is drawn exactly as before. Numbers: База знаний «10 Производители/Споты — размеры и лапки.md».
setTimeout(async () => {
  try {
    const path = require('path');
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    libState.fetcher = id => Promise.resolve(ab(built.models.find(m => m.id === id).file));
    S.ents.length = 0;
    const box = (x, y, w, h) => [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)];
    const D = (kind, x, y, o) => addEnt({ type: 'dev', kind, p: P(x, y), rot: 0, z: 2600, group: 1, layer: 'Электрика', ...(o || {}) });
    const meshes = e => {
      const mb = MB();
      lightMesh(e, mb);
      return mb.meshes();
    };
    const pts = (ms, f) => {
      const out = [];
      for (const m of ms.filter(f)) for (let i = 0; i < m.pos.length; i += 3) out.push([m.pos[i], m.pos[i + 1], m.pos[i + 2]]);
      return out;
    };
    const tris = (ms, f) => ms.filter(f).reduce((a, m) => a + m.pos.length / 9, 0);
    const hash = ms => {
      let h = 0,
        n = 0;
      for (const m of ms)
        for (const v of m.pos) {
          h = (h * 31 + Math.round(v * 10)) | 0;
          n++;
        }
      return h + '/' + n;
    };

    // --- 1. the plaster light is not touched: the same data and, to a tenth of a millimetre, the same mesh as before (v59.271)
    ok(JSON.stringify(LCD.lspotG) === '{"dia":110,"cut":120,"cct":3000,"beam":36,"shape":"round"}', 'LCD.lspotG is not changed');
    ok(!SPOT_MODELS.lspotG && !libModelsOf('electrical', 'spot').some(r => /gyps|гипс/i.test(r.id + r.name)), 'no model of a plaster light in the library');
    const g = D('lspotG', 9000, 9000);
    ok(hash(meshes(g)) === '1143483776/21564', 'the mesh of lspotG: ' + hash(meshes(g)));
    const gq = D('lspotG', 9500, 9000, { lc: { dia: 110, cut: 120, cct: 3000, beam: 36, shape: 'square' } });
    ok(meshes(gq).some(m => /Гипсовый корпус/.test(m.tag)), 'the square plaster light is drawn by the code');

    // --- 2. data of the records
    const R = Object.fromEntries(Object.entries(SPOT_MODELS).map(([k, id]) => [k, libModelInfo(id)]));
    ok(R.lspot && R.lspotS && R.lspotH, 'three records of the type electrical / spot');
    for (const r of Object.values(R)) {
      ok(r.brand === '—' && r.art === 'уточнить' && !/inbright|lightstar|anello|ibsp|b-light/i.test(JSON.stringify(r)), 'no brand in the record ' + r.id);
      ok(r.meta.tris.m <= 300 && r.meta.tris.f <= 80, 'light middle and far stages: ' + JSON.stringify(r.meta.tris));
    }
    const mr = R.lspot.meta,
      msf = R.lspotS.meta,
      mh = R.lspotH.meta;
    ok(mr.dia === 85 && mr.h === 94 && mr.cut === 75 && mr.cutMax === 78, 'recessed: Ø85 × 94, the cut-out 75–78');
    ok(msf.dia === 80 && msf.h === 84, 'surface: Ø80 × 84');
    ok(mh.size.join() === '108.5,105.4,62' && mh.module === 50, 'hidden: 108.5 × 105.4 × 62, the module Ø50');
    ok(mr.tris.n <= 3000 && msf.tris.n <= 1500 && mh.tris.n <= 1500, 'the near stage: ' + [mr.tris.n, msf.tris.n, mh.tris.n]);
    ok(mr.clamp.dirs.length === 2 && mr.clamp.r + 2 <= mr.cut / 2 + 1e-9, 'two clamps, the bracket passes the cut-out');
    // while the file is loading — a stand-in by the sizes
    const s0 = D('lspot', 1000, 1000);
    ok(meshes(s0).every(m => m.tag === 'Спот'), 'a stand-in until the model is loaded');
    for (const id of Object.values(SPOT_MODELS)) await libModelWhen(id);
    ok(Object.values(SPOT_MODELS).every(libModelReady), 'the models are loaded');
    for (const [k, id] of Object.entries(SPOT_MODELS)) {
      const m = libModel(id);
      for (const p of ['lens', 'm_lens', 'f_lens']) ok(m.parts[p], id + ': part ' + p);
      ok(R[k].tris <= R[k].meta.tris.n + R[k].meta.tris.m + R[k].meta.tris.f, id + ': triangles of the record');
    }
    ok(['rim', 'groove', 'refl', 'ring', 'body', 'sink', 'fins', 'brk1', 'brk2', 'arm1', 'arm2', 'wire', 'driver'].every(p => libModel(SPOT_MODELS.lspot).parts[p]), 'parts of the recessed spot');
    ok(['plate', 'gap', 'case', 'refl', 'screws'].every(p => libModel(SPOT_MODELS.lspotS).parts[p]), 'parts of the surface spot');
    ok(['pot', 'flange', 'support', 'module', 'brk1', 'brk2'].every(p => libModel(SPOT_MODELS.lspotH).parts[p]), 'parts of the hidden spot');

    // --- 3. without a ceiling: the sizes of the sources, the tags, the stages
    {
      const ms = meshes(s0);
      const nearSt = m => m.lod === 'n',
        rimP = pts(ms, m => nearSt(m) && m.tag === 'Рамка спота');
      near(Math.max(...rimP.map(p => Math.hypot(p[0], p[1]))), 42.5, 0.06, 'the rim Ø85');
      const all = pts(ms, m => nearSt(m) && /радиатор|Рамка/.test(m.tag));
      near(Math.max(...all.map(p => p[2])) - Math.min(...all.map(p => p[2])), 94, 0.11, 'the height 94');
      near(Math.min(...pts(ms, m => nearSt(m) && m.tag === 'Отражатель (антиблик)').map(p => Math.hypot(p[0], p[1]))), 16, 0.06, 'the cone ends at the lens');
      ok(['Рамка спота', 'Отражатель (антиблик)', 'Линза LED', 'Корпус-радиатор', 'Пружинная лапка', 'Кронштейн лапки', 'Вывод провода', 'Драйвер'].every(t => ms.some(m => m.tag === t)), 'the parts of the spot by name');
      ok(tris(ms, nearSt) === mr.tris.n && tris(ms, m => m.lod === 'm') === mr.tris.m + mr.tris.f, 'the stages: ' + tris(ms, nearSt) + ' / ' + tris(ms, m => m.lod === 'm'));
      ok(ms.every(m => m.lod === 'n' || m.lod === 'm'), 'every mesh belongs to a stage');
    }
    {
      const s = D('lspotS', 3000, 9000),
        ms = meshes(s),
        p = pts(ms, m => m.lod === 'n');
      near(Math.min(...p.map(q => q[2])), 2600 - 110, 0.06, 'surface: the height of the element (110) stretches the body');
      near(Math.max(...p.map(q => Math.hypot(q[0], q[1]))), 40.8, 0.1, 'surface: Ø80 and the heads of the screws');
      s.lc = { dia: 60, h: 180, col: '#1c1c1c', refl: 'white' };
      const p2 = pts(meshes(s), m => m.lod === 'n' && /Корпус/.test(m.tag));
      near(Math.min(...p2.map(q => q[2])), 2600 - 180, 0.06, 'surface: h 180');
      near(Math.max(...p2.map(q => Math.hypot(q[0], q[1]))), 30, 0.06, 'surface: Ø60');
      ok(meshes(s).filter(m => /Корпус/.test(m.tag)).every(m => m.color.map(v => Math.round(v * 255)).join() === '28,28,28'), 'surface: the colour of the body');
    }

    // --- 4. in a plasterboard ceiling: the clamps lie on the top of the sheet, 1 and 2 layers
    const gk = addEnt({ type: 'ceil', kind: 'gkl', pts: box(70, 70, 2860, 2860), z: 2600, gap: 150, sys: 'П113', layers: 1, sheet: 'ГКЛ', stepB: 1000, stepC: 500, stepH: 900, layer: 'Потолки' });
    documentState.docVer++;
    const L = ceilLayout(gk);
    console.log('bear x', L.bear.map(b => Math.round(b[0].x)).join(), 'base y', L.base.map(b => Math.round(b[0].y)).join());
    const armPts = (e, st = 'n') => pts(meshes(e), m => m.lod === st && m.tag === 'Пружинная лапка').map(p => [p[0], p[1], p[2] - e.z]);
    const bx = L.bear[1][0].x,
      by = L.base[0][0].y;
    s0.p = P(bx + 250, by + 300);
    for (const layers of [1, 2]) {
      gk.layers = layers;
      documentState.docVer++;
      const th = ceilTh(gk),
        seat = spotSeat(s0, lcOf(s0));
      ok(seat.th === th && !seat.clash && seat.turn === 0, 'a spot in the field: no turn, th ' + th);
      const a = armPts(s0);
      // the mesh of the clamp is the middle surface of a sheet of 0.6: its lowest point is half a sheet above the plasterboard
      near(Math.min(...a.map(p => p[2])), th + 0.3, 0.06, `layers ${layers}: the bend of the clamp lies on the sheet`);
      ok(a.filter(p => Math.hypot(p[0], p[1]) > 37.5).every(p => p[2] >= th - 0.05), `layers ${layers}: the clamp does not go into the sheet`);
      ok(Math.max(...a.map(p => Math.hypot(p[0], p[1]))) > 37.5 + 25, `layers ${layers}: the open clamp is wider than the hole`);
      ok(armPts(s0, 'm').every(p => p[2] >= th - 0.05), 'the middle stage of the clamp is above the sheet too');
      // the clamp keeps clear of the body: nothing of it inside the radiator
      ok(a.every(p => Math.hypot(p[0], p[1]) > 32.4), 'the clamp is outside the body');
      // the driver lies on the sheet
      near(Math.min(...pts(meshes(s0), m => m.lod === 'n' && m.tag === 'Драйвер').map(p => p[2] - 2600)), th, 0.05, 'the driver lies on the sheet');
    }
    near((spotSeat(s0, lcOf(s0)).a * 180) / Math.PI, 14.2, 1.5, 'two layers: the clamp is flatter');
    gk.layers = 1;
    documentState.docVer++;

    // --- 5. next to a profile: the spot is turned, the data are not; in a corner of two profiles — the remark
    const clearOf = e => {
      const a = armPts(e).filter(p => Math.hypot(p[0], p[1]) > 37.5),
        ca = Math.cos(e.rot || 0),
        sa = Math.sin(e.rot || 0);
      let d = 1e9;
      for (const p of a) {
        const q = L.R.to(P(e.p.x + p[0] * ca - p[1] * sa, e.p.y + p[0] * sa + p[1] * ca));
        for (const [u, v] of L.bear) if (q.y > Math.min(u.y, v.y) && q.y < Math.max(u.y, v.y)) d = Math.min(d, Math.abs(q.x - u.x) - 30);
        for (const [u, v] of L.base) if (q.x > Math.min(u.x, v.x) && q.x < Math.max(u.x, v.x)) d = Math.min(d, Math.abs(q.y - u.y) - 30);
      }
      return d;
    };
    const s1 = D('lspot', bx + 100, by + 300);
    const before = JSON.stringify(s1);
    const seat1 = spotSeat(s1, lcOf(s1));
    ok(!spotHits(gk, s1).length, 'the hole itself is clear of the profile');
    ok(seat1.turn !== 0 && !seat1.clash, 'the clamp would lie on the profile: the spot is turned by ' + Math.round((seat1.turn * 180) / Math.PI) + '°');
    ok(clearOf(s1) > 0, 'the turned clamps are clear of the profiles: ' + clearOf(s1).toFixed(1));
    const drv = pts(meshes(s1), m => m.lod === 'n' && m.tag === 'Драйвер').map(p => L.R.to(P(s1.p.x + p[0], s1.p.y + p[1])));
    ok(drv.every(q => Math.abs(q.x - bx) > 30 && Math.abs(q.y - by) > 30), 'the driver is clear of the profiles');
    s1.rot = 0.3;
    documentState.docVer++;
    ok(clearOf(s1) > 0 && !spotSeat(s1, lcOf(s1)).clash, 'the same with the own turn of the element');
    s1.rot = 0;
    const iss = () => {
      const out = [];
      lightCeilIssues((e, lvl, msg) => out.push([e.id, lvl, msg]));
      return out;
    };
    ok(!iss().some(i => i[0] === s1.id), 'a turned spot gets no remark');
    ok(JSON.stringify(s1) === before, 'the turn is computed: the element is not changed');
    const s2 = D('lspot', bx + 80, by + 80);
    documentState.docVer++;
    ok(!spotHits(gk, s2).length && spotSeat(s2, lcOf(s2)).clash, 'a corner of two profiles: no turn frees the clamps');
    const w2 = iss().filter(i => i[0] === s2.id);
    ok(w2.length === 1 && w2[0][1] === 'warn' && /лапкам спота мешает профиль/.test(w2[0][2]) && /сдвиньте/.test(w2[0][2]), 'the remark about the clamps: ' + JSON.stringify(w2));
    // П112: the base profiles are a level higher, the clamps pass under them
    gk.sys = 'П112';
    documentState.docVer++;
    ok(!spotSeat(s2, lcOf(s2)).clash, 'П112: the base profile is above the clamps');
    gk.sys = 'П113';
    documentState.docVer++;

    // --- 6. the hole on a profile: the old remark and the framing stay, the clamps keep clear of the lintels
    const s3 = D('lspot', bx + 20, by + 400);
    documentState.docVer++;
    const h3 = spotHits(gk, s3);
    ok(h3.length === 1 && h3[0].kind === 'bear', 'the hole cuts a bearing profile');
    const w3 = iss().filter(i => i[0] === s3.id);
    ok(w3.some(i => /Спот попадает на несущий профиль ГКЛ-потолка — сдвиньте или сделайте обрамление/.test(i[2])), 'the remark about the hole and the framing as before');
    {
      const mb = MB((x, y, z) => [x, y, z]);
      const gg = { add() {}, children: [], userData: {} };
      const keep = meshGroup;
      let got = null;
      meshGroup = ms => ((got = ms), { children: [], userData: {} });
      groupAddMesh = () => {};
      addCeilLightParts(gk, gg);
      meshGroup = keep;
      ok(got && got.some(m => /Обрамление отверстия/.test(m.tag)), 'the framing of the hole is drawn');
      const seat = spotSeat(s3, lcOf(s3)),
        s = frameHalf(75),
        q = L.R.to(s3.p);
      ok(!seat.clash, 'a framed spot: the clamps find a free turn');
      const a = armPts(s3)
        .filter(p => Math.hypot(p[0], p[1]) > 37.5)
        .map(p => L.R.to(P(s3.p.x + p[0], s3.p.y + p[1])));
      ok(a.every(p => Math.abs(Math.abs(p.y - q.y) - s) > 30 || Math.abs(p.x - q.x) > s), 'the clamps do not pass through the lintels');
    }

    // --- 7. the options of the element: the zones move, the clamps are not distorted
    {
      const armSize = e => {
        const a = armPts(e),
          t = spotSeat(e, lcOf(e)).turn,
          u = a.map(p => p[0] * Math.cos(t) + p[1] * Math.sin(t)).filter(v => v > 0),
          w = a.filter(p => p[0] * Math.cos(t) + p[1] * Math.sin(t) > 0).map(p => -p[0] * Math.sin(t) + p[1] * Math.cos(t));
        return [Math.max(...u) - Math.min(...u), Math.max(...w) - Math.min(...w), Math.min(...u)];
      };
      const a0 = armSize(s0);
      s0.lc = { ...lcOf(s0), dia: 110, cut: 95, col: '#22262b', refl: 'gold' };
      documentState.docVer++;
      const ms = meshes(s0),
        a1 = armSize(s0);
      near(Math.max(...pts(ms, m => m.lod === 'n' && m.tag === 'Рамка спота').map(p => Math.hypot(p[0], p[1]))), 55, 0.06, 'dia 110: the rim');
      near(Math.max(...pts(ms, m => m.lod === 'n' && /Корпус/.test(m.tag)).map(p => Math.hypot(p[0], p[1]))), 46.5, 0.06, 'cut 95: the body passes the hole');
      near(a1[0], a0[0], 0.05, 'the clamp keeps its length');
      near(a1[1], a0[1], 0.05, 'the clamp keeps its width (9)');
      near(a1[1], 9, 0.05, 'the width of the clamp');
      near(a1[2] - a0[2], 10, 0.05, 'the clamp moves out with the body');
      ok(ms.filter(m => m.tag === 'Рамка спота').every(m => m.color.map(v => Math.round(v * 255)).join() === '34,38,43'), 'the colour of the rim');
      ok(ceilSpotCuts(gk).some(h => h.p === s0.p && h.r === 47.5), 'the real hole in the ceiling follows the cut-out');
    }

    // --- 8. the hidden spot in a stretch ceiling: the brackets reach the slab, the hole of the film, no platform
    const st = addEnt({ type: 'ceil', kind: 'stretch', str: { col: '#f2f1ec' }, pts: box(3070, 70, 2860, 2860), z: 2600, gap: 120, layer: 'Потолки' });
    const sh = D('lspotH', 4500, 1500);
    documentState.docVer++;
    {
      const ms = meshes(sh),
        b = pts(ms, m => m.lod === 'n' && m.tag === 'Кронштейн к перекрытию');
      near(Math.max(...b.map(p => p[2])), 2600 + 120, 0.3, 'the brackets of the housing reach the slab');
      const pot = pts(ms, m => m.lod === 'n' && m.tag === 'Корпус скрытого монтажа');
      ok(Math.min(...pot.map(p => p[2])) >= 2600 + 2, 'the housing stands on the film');
      near(Math.max(...pot.map(p => Math.abs(p[1]))), 52.7, 0.06, 'the flange 105.4 across the flats');
      near(Math.max(...pot.map(p => p[2])) - Math.min(...pot.map(p => p[2])), 62, 0.06, 'the height 62');
      const cuts = ceilSpotCuts(st);
      ok(cuts.length === 1 && Math.abs(cuts[0].r - 32.4) < 0.01, 'the hole of the film is the seat of the support Ø64.8');
      let got = [];
      const keep = meshGroup;
      meshGroup = m2 => ((got = m2), { children: [], userData: {} });
      groupAddMesh = () => {};
      addCeilLightParts(st, { add() {}, children: [], userData: {} });
      meshGroup = keep;
      ok(!got.some(m => /Закладная платформа|Термокольцо/.test(m.tag)), 'no platform under the housing of the hidden spot');
      sh.lc = { ...lcOf(sh), dia: 90 };
      near(Math.max(...pts(meshes(sh), m => m.lod === 'n' && m.tag === 'Корпус скрытого монтажа').map(p => Math.abs(p[1]))), (52.7 * 90) / 70, 0.1, 'dia 90: the housing is scaled');
    }

    // --- 9. an old project: the elements are not changed by drawing and checking
    {
      const old = [
        { type: 'dev', kind: 'lspot', p: P(600, 2000), rot: 0, z: 2600, group: 1, layer: 'Электрика', lc: { dia: 85, cut: 75, cct: 3000, beam: 36, ring: 'round', col: '#f4f8f4', refl: 'black' } },
        { type: 'dev', kind: 'lspotS', p: P(900, 2300), rot: 0.5, z: 2600, group: 1, layer: 'Электрика', lc: { dia: 80, h: 110, cct: 3000, beam: 36, col: '#f4f8f4', refl: 'black' } },
        { type: 'dev', kind: 'lspotH', p: P(4000, 2000), rot: 0, z: 2600, group: 1, layer: 'Электрика', lc: { dia: 70, cut: 72, cct: 3000, beam: 36 } },
        { type: 'dev', kind: 'lspotG', p: P(1500, 2300), rot: 0, z: 2600, group: 1, layer: 'Электрика', lc: { dia: 110, cut: 120, cct: 3000, beam: 36, shape: 'round' } }
      ].map(o => addEnt(o));
      documentState.docVer++;
      const snap = JSON.stringify(old);
      for (const e of old) {
        ok(meshes(e).length > 0, 'an old ' + e.kind + ' is drawn');
        ok(key3(e) !== null, 'the cache key');
        devCfgPanel(e);
      }
      iss();
      ceilLightsKey(gk);
      ok(JSON.stringify(old) === snap, 'the old elements are not changed');
      ok(XT.dev.spec, 'the specification hook of a device');
      // the key of the 3D follows the seat: another sheet — another key
      const k1 = key3(old[0]);
      gk.layers = 2;
      documentState.docVer++;
      ok(key3(old[0]) !== k1, 'the 3D of a spot is rebuilt when the sheet changes');
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 50);
