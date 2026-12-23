// hv1: air handling units by the drawings of the makers (Midea HRV-D (C), Gree FHBQGL-D, Breezart 500 Lux RP SB, Komfovent Domekt R 400 F / R 700 F): the body,
// the axes of the spigots, the points of the rods, the ports against the table of the drawings (typed here again, not read from the model); the geometry of the models
// themselves; the two executions; the figures a maker does not give stay empty; an older project (v59.259, tests/fixtures/hv1-old-ahu.json) keeps its ducts on the spigots.
(async () => {
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const ROOT = path.join(__dirname, '..', '..');
    S.ents.length = 0;
    S.ceil = 2700;
    S.vent = defaultVent();
    const lay = ensureLayer('Вентиляция');
    const mk = (model, o = {}) =>
      addEnt({
        type: 'hvu',
        kind: 'ahu',
        model,
        flow: AHU_CAT[model].q,
        sysS: 'П1',
        sysE: 'В1',
        p: P(0, 0),
        rot: 0,
        z: 2000,
        layer: lay,
        ...o
      });
    // L W H of the body; Ø of the duct, Ø of the spigot; length over the spigots; the axes across from the middle of the body (local y: + is down on the plan) of
    // outdoor, exhaust, supply, extract; height of the axis; rods along × across and their height; weight, max flow, pressure
    const T = {
      'midea-hrv-d200': [1007, 641, 272, 150, 144, 1195, [177.5, -178.5, 177.5, -178.5], 136, 1054, 588, 246, 0, 0, 0],
      'midea-hrv-d300': [1007, 756, 272, 150, 144, 1195, [216, -215, 216, -215], 136, 1055, 701, 244, 0, 0, 0],
      'midea-hrv-d400': [1081, 1046, 272, 200, 198, 1276, [275, -320, 320, -275], 136, 1129, 991, 244, 0, 0, 0],
      'midea-hrv-d500': [
        1138,
        949,
        390,
        250,
        244,
        1311,
        [217.5, -247.5, 247.5, -217.5],
        195,
        1071,
        1005,
        216,
        62,
        650,
        65
      ],
      'midea-hrv-d800': [
        1138,
        1129,
        390,
        250,
        244,
        1311,
        [280.5, -335.5, 336.5, -279.5],
        195,
        1071,
        1185,
        216,
        77,
        1100,
        100
      ],
      'midea-hrv-d1000': [
        1138,
        1375,
        390,
        250,
        244,
        1311,
        [306.5, -457.5, 460.5, -303.5],
        195,
        1071,
        1431,
        216,
        85,
        1400,
        110
      ],
      'gree-fhbqgl-d1_5': [1160, 700, 220, 150, 150, 1326, [-94, 224, -90, 221], 110, 1000, 740, 220, 50, 0, 100],
      'gree-fhbqgl-d2_5': [1160, 700, 220, 150, 150, 1326, [-94, 224, -90, 221], 110, 1000, 740, 220, 50, 0, 100],
      'gree-fhbqgl-d3_5': [
        1200,
        785,
        240,
        150,
        150,
        1366,
        [-181.5, 242.5, -137.5, 239.5],
        120,
        897,
        825,
        240,
        60,
        0,
        100
      ],
      'gree-fhbqgl-d5': [
        1385,
        785,
        240,
        185,
        185,
        1584,
        [-140.5, 242.5, -126.5, 239.5],
        120,
        1203,
        825,
        240,
        71.5,
        0,
        100
      ],
      'brz-500rp': [1230, 787, 370, 160, 158, 1348, [-189.5, 189.5, -189.5, 189.5], 220, 1267, 744, 368, 90, 500, 115],
      'komf-r400f': [1170, 700, 310, 200, 200, 1215, [-175, 110, 110, -175], 165, 1101, 748, 282, 65, 421, 100],
      'komf-r700f': [1240, 850, 420, 250, 250, 1285, [-190, 245, 245, -190], 221, 0, 0, 419, 93, 764, 100]
    };
    ok(
      Object.keys(AHU_CAT).filter(k => AHU_CAT[k].mdl).length === Object.keys(T).length,
      'every machine with a model is in the table'
    );
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const src = baker.findModels(path.join(ROOT, 'models', 'src'));
    for (const [k, [L, W, H, d, dO, L2, ys, zo, hx, hy, hz, kg, qmax, pa]] of Object.entries(T)) {
      const e = mk(k, /^(brz|komf)/.test(k) ? { exec: k === 'brz-500rp' ? 'L' : 'R' } : {});
      const a = AHU_CAT[k],
        g = ahuGeo(e);
      ok(g, k + ' has a geometry');
      ok(
        hvDim(e).join() === [L, W, H].join() && g.L === L && g.W === W && g.H === H,
        `${k} body ${hvDim(e)} / ${g.L}×${g.W}×${g.H}`
      );
      ok(a.d === d && g.do === dO, `${k} Ø ${a.d} / ${g.do}`);
      ok((a.kg || 0) === kg && (a.qmax || 0) === qmax && (a.pa || 0) === pa, `${k} figures of the sheet`);
      const sp = hvSpigotsL(e);
      ok(sp.length === 4, k + ' four spigots');
      ['oda', 'eha', 'sup', 'eta'].forEach((r, i) => {
        const q = sp.find(x => x.role === r);
        near(q.y, ys[i], 1.1, `${k} axis of ${r}`);
        near(q.z, zo, 0.1, `${k} height of the axis of ${r}`);
        near(q.x, (/oda|eha/.test(r) ? -L2 : L2) / 2, 0.6, `${k} end of ${r}`);
        ok(q.d === d, `${k} duct Ø of ${r}`);
      });
      ok(g.hang.length === 4, k + ' four rods');
      const X = g.hang.map(p => p[0]),
        Y = g.hang.map(p => p[1]);
      if (hx) near(Math.max(...X) - Math.min(...X), hx, 1, k + ' rods along');
      if (hy) near(Math.max(...Y) - Math.min(...Y), hy, 1, k + ' rods across');
      ok(
        g.hang.every(p => Math.abs(p[2] - hz) < 0.1),
        `${k} height of the lugs ${g.hang[0][2]}`
      );
      // the model: the box of the body and the spigots at the same numbers, few triangles, everything within reach
      const rec = libModelInfo(a.mdl);
      ok(rec && rec.tris < 12500, `${k} triangles ${rec && rec.tris}`);
      const x = src.find(s => s.json.id === a.mdl);
      const m = kmbDecode(
        (b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))(baker.buildModel(x.dir, x.json).kmb)
      );
      libModelInject(a.mdl, m);
      const by = tag => {
        const o = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], v: [] };
        for (const c of Object.values(m.parts).flat())
          if (!tag || tag.test(c.tag))
            for (let i = 0; i < c.v.length; i += 3) {
              o.v.push([c.v[i], c.v[i + 1], c.v[i + 2]]);
              for (let j = 0; j < 3; j++)
                ((o.lo[j] = Math.min(o.lo[j], c.v[i + j])), (o.hi[j] = Math.max(o.hi[j], c.v[i + j])));
            }
        return o;
      };
      const lid = by(/^(Крышка корпуса|Задняя стенка корпуса)$/);
      near(lid.hi[0] - lid.lo[0], L, 0.3, k + ' length of the model');
      near(lid.hi[1] - lid.lo[1], W, 0.3, k + ' width of the model');
      near(lid.hi[2], H, 0.3, k + ' height of the model');
      const tube = by(/^Патрубок воздуховода$/);
      near(tube.hi[0] - tube.lo[0], L2, 1.1, k + ' length over the spigots');
      // the rim of every spigot is a circle of its Ø round the axis of the port
      for (const q of sp) {
        const rim = tube.v.filter(v => Math.abs(v[0] - q.x) < 0.8 && Math.hypot(v[1] + q.y, v[2] - q.z) < dO / 2 + 1);
        ok(rim.length >= 48, `${k} rim of ${q.role}: ${rim.length}`);
        near(Math.max(...rim.map(v => Math.hypot(v[1] + q.y, v[2] - q.z))), dO / 2, 0.3, `${k} radius of ${q.role}`);
      }
      // the cable entries stand on the machine: a vertex of an entry / a gland within 30 mm of the port
      for (const q of [g.pwr, g.ctl]) {
        const en = by(/ввод|Сальник|Кабель/).v;
        ok(
          en.some(v => Math.hypot(v[0] - q.x, v[1] + q.y, v[2] - q.z) < 30),
          `${k} cable entry at the port`
        );
      }
      // 3D: built without a mirror (the triangles look outwards) and with the rods at the lugs
      const mb = MB();
      hvBuild(e, mb);
      const me = mb.meshes().filter(q => /^(Крышка корпуса|Задняя стенка корпуса)$/.test(q.tag));
      ok(me.length, k + ' body in 3D');
      let vol = 0;
      for (const q of me)
        for (let i = 0; i < q.pos.length; i += 9) {
          const [ax, ay, az, bx, by_, bz, cx, cy, cz] = q.pos.slice(i, i + 9);
          vol += ax * (by_ * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by_ * cx);
        }
      // the local frame of an element is left-handed (y looks down on the plan), so the sign of the volume is negative in it
      ok(vol < 0, `${k} the faces look outwards`);
      ok(
        mb.meshes().some(q => /шпилька/.test(q.tag)),
        k + ' rods'
      );
      eraseIds([e.id]);
    }
    // the two executions: the mirror across, the ends stay
    for (const k of ['brz-500rp', 'komf-r700f']) {
      const a = mk(k, { exec: 'R' }),
        b = mk(k, { exec: 'L' });
      for (const r of ['oda', 'eha', 'sup', 'eta']) {
        const p = hvSpigotsL(a).find(q => q.role === r),
          q = hvSpigotsL(b).find(x => x.role === r);
        ok(Math.abs(p.y + q.y) < 0.01 && p.x === q.x && p.z === q.z, `${k} ${r}: R and L are mirrored`);
      }
      eraseIds([a.id, b.id]);
    }
    // Komfovent: exhaust and supply in one row, the outdoor air and the extract in the other (the drawing, R1 and L1)
    {
      const e = mk('komf-r400f', { exec: 'R' });
      const y = r => hvSpigotsL(e).find(q => q.role === r).y;
      ok(y('eha') === y('sup') && y('oda') === y('eta') && y('eha') !== y('oda'), 'rows of the rotary unit');
      ok(hvSpigotsL(e).length === 4, 'ETB is capped');
      setPathX(e, 'etb', true);
      const q = hvSpigotsL(e)[4];
      ok(q && q.d === 125 && q.dir[1] === 1 && q.role === 'eta', 'ETB Ø125 on the side of the exhaust');
      near(q.x, -585 + 392, 0.1, 'ETB 392 from the end');
      near(q.z, 110, 0.1, 'ETB 110 from the face of the lid');
      ok(!climPorts(e).some(p => p.k === 'drain'), 'the sheet has no drain');
      eraseIds([e.id]);
    }
    // ports of the others
    {
      const b = mk('brz-500rp', { exec: 'L' });
      const dr = climPorts(b).find(p => p.k === 'drain');
      ok(
        dr && dr.d === 16 && Math.abs(dr.p.x + 699) < 1 && Math.abs(dr.p.y + 35) < 1,
        'Breezart: drain Ø16 on the street end ' + JSON.stringify(dr && dr.p)
      );
      const w = mk('midea-hrv-d300');
      ok(
        !climPorts(w).some(p => p.k === 'drain') && climPorts(w).some(p => p.k === 'pwr'),
        'Midea: no drain, a power entry'
      );
      const g = ahuGeo(w);
      ok(
        g.hatch && g.hatch[1] >= g.W / 2 + 399 && Math.abs(g.hatch[2] - g.hatch[0] - 450) < 1,
        'hatch 450×450 at 400 from the machine, on the side of the electric box'
      );
      ok(g.box[1][3] > g.W / 2 && g.pwr.y > g.W / 2, 'the electric box is on the same side');
      // nothing is made up: no max flow, no pressure → no working point, no false «limit»
      ok(hvMachine(w).pa == null && hvMachine(w).qmax == null, 'unknown figures stay unknown');
      ok(!hvChecks(w).some(c => /NaN|undefined/.test(c[1])), 'checks without NaN');
      w.flow = 400;
      ok(
        hvChecks(w).some(c => c[0] === 'warn' && /больше номинального 300/.test(c[1])),
        'over the nominal flow'
      );
      const pn = XT.hvu.panel(w);
      ok(/не указан производителем/.test(pn) && !/undefined|NaN/.test(pn), 'the panel says what is not given');
      const names = [];
      XT.hvu.spec(w, (s_, k, i, f) => (names.push(i.name), f({ q: 0, ids: [] })));
      ok(
        names.some(n => /Midea HRV-D300\(C\)/.test(n)) &&
          names.some(n => /шпилька М10/.test(n)) &&
          !names.some(n => /Сифон/.test(n)),
        'spec: ' + names.join('|')
      );
      // changing the model gives the execution of its drawing
      setPathX(w, 'model', 'komf-r400f');
      XT.hvu.onSet(w, 'model', 'komf-r400f');
      ok(w.exec === 'R' && !ahuGeo(w).old, 'a newly chosen Komfovent stands as R1');
      eraseIds([b.id, w.id]);
    }
    // an older project
    {
      const js = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'hv1-old-ahu.json'), 'utf8');
      const was = JSON.parse(js);
      restore(js);
      const us = S.ents.filter(e => e.type === 'hvu');
      ok(us.length === 3, 'three machines');
      for (const u of us) {
        const o = (was.ents || was.S.ents).find(e => e.id === u.id);
        ok(u.p.x === o.p.x && u.p.y === o.p.y && u.rot === o.rot, u.model + ' stays in its place');
        ok(u.exec == null, u.model + ': the execution is not chosen for the user');
        for (const q of hvSpigots(u)) {
          const at = S.ents.filter(
            d =>
              d.type === 'duct' &&
              [0, d.pts.length - 1].some(
                i =>
                  Math.hypot(d.pts[i].x - q.p[0], d.pts[i].y - q.p[1]) < 1.5 &&
                  Math.abs((d.pts[i].z != null ? d.pts[i].z : d.z) - q.p[2]) < 1.5
              )
          );
          ok(at.length === 1, `${u.model}: the duct of ${q.role} is on its spigot (${at.length})`);
          if (!at[0].flex) {
            // no jog at the spigot: the first leg goes along the axis
            const d = at[0],
              i = Math.hypot(d.pts[0].x - q.p[0], d.pts[0].y - q.p[1]) < 1.5 ? 0 : d.pts.length - 1,
              b = d.pts[i === 0 ? 1 : i - 1],
              v = [b.x - q.p[0], b.y - q.p[1]],
              l = Math.hypot(...v);
            ok(
              l < 2 || Math.abs(v[0] * q.dir[1] - v[1] * q.dir[0]) < 1.5,
              `${u.model}: ${q.role} leaves along the axis ${v}`
            );
          }
        }
        if (/^komf/.test(u.model))
          ok(
            hvChecks(u).some(c => /прежних версиях/.test(c[1])),
            'the former places of supply and extract are named'
          );
      }
      // the second duct of the supply still meets the first
      const sup = S.ents.filter(d => d.type === 'duct' && d.sys === 'П1' && !d.flex);
      for (const u of us) {
        const q = hvSpigots(u).find(x => x.role === 'sup');
        const d1 = sup.find(d => Math.hypot(d.pts[0].x - q.p[0], d.pts[0].y - q.p[1]) < 1.5),
          e1 = d1.pts[d1.pts.length - 1];
        ok(
          sup.some(d => d !== d1 && Math.hypot(d.pts[0].x - e1.x, d.pts[0].y - e1.y) < 1.5),
          u.model + ': the next duct is still joined'
        );
      }
      const br = us.find(u => u.model === 'brz-500rp');
      ok(climPortStatus(br).find(s => s.port.k === 'drain').ok, 'the drain pipe reaches the new outlet');
      const j1 = snapshot();
      restore(j1);
      const num = s => JSON.stringify(JSON.parse(s).ents || JSON.parse(s).S.ents);
      ok(num(snapshot()) === num(j1), 'a second opening changes nothing');
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 4).join(' | '));
  }
})();
