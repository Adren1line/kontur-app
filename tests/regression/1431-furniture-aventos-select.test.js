// av1: AVENTOS of the antresol flap chosen by hand (aventos.js): the data of the 7 kinds (every article with a model is in the library), the hint by the catalogue (HS / HL tables of KH and FG),
// the checks (a mismatch is a warning, not a ban), the specification (no choice — the old row; «нет» — no row; a kind — the set with articles), the model on both side panels
// (the same distance from the panel on the left and on the right, the top under the top panel), the sets exported as exploded pieces are split into parts (the cap is put over its mechanism),
// the table of the sizes of the 100 models of the batch 1 in the knowledge base (the numbers = the library, the catalogue values within 1 mm). An old project (no keys) builds as before.
(async () => {
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    // ---- data: kinds, articles, models
    ok(AV_ORDER.length === 7 && AV_ORDER.every(k => AV_KINDS[k]), 'seven kinds');
    const noModel = [];
    for (const k of AV_ORDER) {
      const K = AV_KINDS[k];
      ok(K.mechs.length > 0 && K.src, 'kind ' + k);
      for (const m of K.mechs) {
        const r = avRec(m);
        if (!r) noModel.push(m.art);
        else ok(r.type === 'lift' && r.brand === 'Blum', 'type of ' + m.art);
      }
      for (const a of K.arms || []) ok(LIBMODELS.some(r => r.art === a.art && r.type === 'lift'), 'lever model ' + a.art);
    }
    // the articles of the catalogue that have no model in the batch 1 (Euro-screw HK top 22K23x0…, the HK-S T06 of the size E)
    ok(noModel.join() === '20K2E00T06', 'mechanisms without a model: ' + noModel.join());
    ok(avRec({ art: '20K2B00.06', lib: '20K2B00.N6' }).art === '20K2B00.N6', 'HK-S: the article of the catalogue → the file');
    // ---- hint by the catalogue: HS / HL tables of KH and FG
    let h = avHint('hs', { KH: 600, FG: 10 });
    ok(h.ok && h.mechs.join() === '22S2510,22S2500', 'HS KH 600 FG 10: ' + h.mechs);
    h = avHint('hl', { KH: 450, FG: 5 });
    ok(h.arms.join() === '22L3800' && h.mechs.join() === '22L2510,22L2500', 'HL KH 450 FG 5: ' + h.arms + ' / ' + h.mechs);
    h = avHint('hl', { KH: 700, FG: 5 });
    ok(!h.ok && h.mechs.length === 0, 'HL KH 700 is out of the range 300–580');
    h = avHint('hk', { KH: 450, FG: 20 });
    // av5: LF = KH × FG (catalogue ru p. 50): 450 × 20 = 9000 — the end of 22K2900 (3200–9000), a trial application
    ok(!h.ok && h.lines.some(l => /больше 18 кг/.test(l)) && h.lines.some(l => /LF = KH × FG = 450 × 20 = 9000/.test(l)) && h.rec === '22K2900' && h.lines.some(l => /пробная установка/.test(l)), 'HK: FG over 18 kg, LF 9000 → 22K2900: ' + h.lines.join(' | '));
    ok(avFrontKg({ x0: 0, x1: 1000, z0: 0, z1: 500, ft: { kg: 11.5 } }) === 5.75, 'FG = area × kg/m²');
    // ---- the casework: antresol with the lift
    window.__legacySample = false;
    sample('modern');
    S.ents.length = 0;
    const mk = (b, cfg) => {
      const e = cwCreate([{ a: P(500, 300), b: P(b, 300) }], 'wardrobe', x => ((x.id = S.nextId++), S.ents.push(x), x));
      Object.assign(e.cfg, { topFill: 'ant', antH: 450, antOpen: 'lift' }, cfg || {});
      return e;
    };
    const bill = e => [...cwHardware(e)].map(r => r.n);
    const checks = e => cwChecks(e).map(c => c[1]);
    const old = mk(1500);
    const flaps = cwGeom(old).fronts.filter(f => f.kind === 'flap').length;
    ok(flaps === 2, 'two flaps: ' + flaps);
    ok(old.cfg.lift === '' && bill(old).some(n => /Blum AVENTOS HF \(складной подъёмник\)/.test(n)), 'no choice: the old row');
    const none = mk(1500, { lift: 'none' });
    ok(!bill(none).some(n => /AVENTOS/.test(n)), '«нет»: no AVENTOS row');
    const hk = mk(1500, { lift: 'hk', liftArt: '22K2300' });
    const rows = [...cwHardware(hk)];
    const r1 = rows.find(r => /AVENTOS HK top 22K2300 — силовые механизмы/.test(r.n));
    ok(r1 && r1.q === 2, 'HK: the set of the mechanisms ×2 flaps: ' + JSON.stringify(r1));
    ok(rows.some(r => /22K8000/.test(r.n) && r.q === 2) && rows.some(r => /20S4200/.test(r.n)), 'HK: caps and the front fixing');
    ok(!rows.some(r => /складной подъёмник|подъёмник антресоли/.test(r.n)), 'HK: the old row is replaced');
    const hl = mk(1500, { lift: 'hl', liftArt: '22L2510', liftArm: '22L3800' });
    ok(bill(hl).some(n => /22L3800 — рычаги/.test(n)) && bill(hl).some(n => /22Q1076U/.test(n)), 'HL: lever and the stabilizer rod');
    ok(!bill(hl).some(n => /22Q080Z/.test(n)), 'HL: no connector kit under 1190 mm of the inner width');
    // checks: warnings, not bans
    // av5: the power factor LF = KH × FG of this flap is just over 22K2300 (420–1610) — a warning naming the fitting set; with it — no remark
    ok(checks(hk).some(m => /LF = \d+ вне диапазона 22K2300 \(420–1610\): подходит 22K2500/.test(m)), 'HK: LF out of 22K2300: ' + checks(hk).filter(m => /AVENTOS/.test(m)));
    const hk5 = mk(1500, { lift: 'hk', liftArt: '22K2500' });
    ok(!checks(hk5).some(m => /AVENTOS/.test(m)), 'HK in range: no remark: ' + checks(hk5).filter(m => /AVENTOS/.test(m)));
    const hs = mk(1500, { lift: 'hl', liftArt: '22L2510', liftArm: '22L3800', antH: 700 });
    ok(checks(hs).some(m => /высота корпуса 7\d\d мм вне диапазона каталога \(300–580/.test(m)), 'HL at 700: out of the range');
    const bad = mk(1500, { lift: 'hk', liftArt: '22S2510' });
    ok(checks(bad).some(m => /механизм 22S2510 не из вида/.test(m)), 'the mechanism of another kind');
    const tip = mk(1500, { lift: 'hk', liftArt: '22K2300T' });
    ok(checks(tip).some(m => /\(T\) — без пружины, для TIP-ON/.test(m)), 'T without TIP-ON');
    tip.cfg.handle = 'push';
    ok(!checks(tip).some(m => /\(T\)/.test(m)), 'T with TIP-ON: no remark');
    ok(!checks(mk(1500, { lift: 'hk' })).every(m => !/не выбран/.test(m)), 'not chosen: info');
    ok(avChecks({ lift: 'hk', liftArt: '22K2300' }, { KH: 450, KB: 400, FG: 20 }).some(q => /больше 18 кг/.test(q.text)), 'FG over 18 kg');
    ok(avChecks({ lift: 'hs', liftArt: '22S2210' }, { KH: 600, KB: 400, FG: 10 }).some(q => /22S2210 по таблице каталога для KH 350–540/.test(q.text)), 'HS mechanism out of its KH');
    // ---- the model on both side panels
    const inj = id => libModelInject(id, kmbDecode(ab(built.models.find(x => x.id === id).rawBuf)));
    const G = cwGeom(hk);
    const secs = G.fronts.filter(f => f.kind === 'flap').map(f => f.sec);
    const tagOf = re => ms => ms.filter(m => re.test(m.tag || ''));
    const box = ms => {
      const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (const m of ms)
        for (let i = 0; i < m.pos.length; i += 3)
          for (let a = 0; a < 3; a++) {
            b[a] = Math.min(b[a], m.pos[i + a]);
            b[a + 3] = Math.max(b[a + 3], m.pos[i + a]);
          }
      return b;
    };
    ok(tagOf(/22K2300/)(cwMeshes(hk)).length === 0, 'no model loaded: builds without the unit');
    const k0 = hwReady();
    inj('blum-22k2300');
    ok(hwReady() === k0 + 1, 'hwReady counts the lift model');
    const ms = tagOf(/22K2300/)(cwMeshes(hk));
    ok(ms.length > 0 && ms.every(m => m.hw), 'the units are hardware (x-ray)');
    const t = G.t;
    const s0 = secs[0];
    const all = box(ms);
    // av5: by the instruction of Blum (brochure p. 43) the top of the HK top unit is 3 mm under the top panel, its front end at the front edge of the side panel
    near(all[5], G.zt - t - 3, 0.6, 'the top of the unit 3 mm under the top panel');
    near(all[4] - 300, G.yF, 0.6, 'the front end of the unit at the front edge of the panel');
    ok(all[3] - all[0] > 800, 'the units stand on the panels of both sections');
    const Lx = [],
      Rx = [];
    for (const m of ms)
      for (let i = 0; i < m.pos.length; i += 3) {
        const x = m.pos[i] - 500;
        if (x > s0.ix0 - 0.5 && x - s0.ix0 < 40) Lx.push(x - s0.ix0);
        if (x < s0.ix1 + 0.5 && s0.ix1 - x < 40) Rx.push(s0.ix1 - x);
      }
    near(Math.min(...Lx), 0, 0.6, 'left unit: the plane against the left panel');
    near(Math.max(...Lx), Math.max(...Rx), 0.6, 'left and right units: the same depth into the interior (mirrored)');
    near(Math.min(...Rx), 0, 0.6, 'right unit: the plane against the right panel');
    // ---- the unit stays inside the section: not outside the outer plane of the panel, not in the top panel, not in the front, not on the shelf (0,5 mm); both panels mirrored inward
    const inside = (e, art, id) => {
      inj(id);
      const g = cwGeom(e),
        f = g.fronts.find(q => q.kind === 'flap'),
        s = f.sec;
      const um = tagOf(new RegExp(art))(cwMeshes(e));
      ok(um.length > 0, art + ': drawn');
      for (const m of um)
        for (let i = 0; i < m.pos.length; i += 3) {
          const x = m.pos[i] - 500,
            y = m.pos[i + 1] - 300,
            z = m.pos[i + 2];
          if (x > s.ix1 + 0.5 && x < g.runs[0].secs[1].sec && false) continue;
          ok(z <= g.zt - g.t + 0.5, `${art}: under the top panel z=${z}`);
          ok(y <= g.yF + 0.5 && y >= g.yB - 0.5, `${art}: behind the front plane and before the back y=${y}`);
          ok(z >= g.zA + g.t / 2 - 0.5, `${art}: above the shelf of the antresol z=${z}`);
        }
      // x: the units of a section lie between its inner faces
      const secs2 = g.fronts.filter(q => q.kind === 'flap').map(q => q.sec);
      for (const m of um)
        for (let i = 0; i < m.pos.length; i += 3) {
          const x = m.pos[i] - 500;
          ok(secs2.some(q => x >= q.ix0 - 0.5 && x <= q.ix1 + 0.5), `${art}: not outside the inner faces of the panels x=${x}`);
        }
      const q0 = secs2[0];
      let lo = 1e9,
        hi = -1e9;
      for (const m of um)
        for (let i = 0; i < m.pos.length; i += 3) {
          const x = m.pos[i] - 500;
          if (x <= q0.ix1 + 0.5 && x >= q0.ix0 - 0.5) (lo = Math.min(lo, x - q0.ix0)), (hi = Math.max(hi, q0.ix1 - x));
        }
      // the farthest point from the left panel mirrored = the farthest from the right one: units look inward from both
      let dl = 0,
        dr = 0;
      for (const m of um)
        for (let i = 0; i < m.pos.length; i += 3) {
          const x = m.pos[i] - 500;
          if (x >= q0.ix0 - 0.5 && x <= q0.ix0 + 60) dl = Math.max(dl, x - q0.ix0);
          if (x <= q0.ix1 + 0.5 && x >= q0.ix1 - 60) dr = Math.max(dr, q0.ix1 - x);
        }
      near(dl, dr, 0.6, art + ': mirrored inward');
    };
    for (const [kind, art, id, h] of [
      ['hk', '22K2300', 'blum-22k2300', 450],
      ['hl', '22L2510', 'blum-22l2510', 450],
      ['hf', '22F2510', 'blum-22f2510', 500],
      ['hs', '22S2510', 'blum-22s2510', 450],
      ['hkxs', '20K1101', 'blum-20k1101', 450],
      ['hki', '24K2300', 'blum-24k2300', 450]
    ])
      inside(mk(1500, { lift: kind, liftArt: art, antH: h }), art, id);
    // ---- a set exported as exploded pieces: parts, assembled
    const SETS = ['20K2B00.N6', '20K2B00TN6', '20K2C00.N6', '20K2C00TN6', '20K2E00.N6'];
    for (const a of SETS) {
      const r = built.recs.find(q => q.art === a);
      ok(r && r.parts.length >= 3, 'parts of ' + a + ': ' + (r && r.parts));
      ok(r.parts.some(p => /^mech/.test(p)) && r.parts.some(p => /^cap/.test(p)) && r.parts.includes('logo'), 'mechanism, cap, brand plate of ' + a + ': ' + r.parts);
      const m = kmbDecode(ab(built.models.find(x => x.id === r.id).rawBuf));
      let n = 0;
      for (const p of r.parts) {
        const q = (m.parts[p] || []).reduce((s, c) => s + c.i.length / 3, 0);
        ok(q > 100, a + ' part ' + p + ' has triangles: ' + q);
        n += q;
      }
      ok(n === r.tris, a + ': the parts hold all the triangles ' + n + ' vs ' + r.tris);
    }
    for (const a of ['22L3200', '22L3500', '22L3800', '22L3900', '22Q080Z', '22L6001', '24K8000', '78Z5530T28', '78Z550ATA6']) {
      const r = built.recs.find(q => q.art === a);
      ok(r.parts.length >= 2, a + ' is split: ' + r.parts);
      const m = kmbDecode(ab(built.models.find(x => x.id === r.id).rawBuf));
      ok(r.parts.reduce((s, p) => s + (m.parts[p] || []).reduce((q, c) => q + c.i.length / 3, 0), 0) === r.tris, a + ': all triangles are in parts');
    }
    ok(built.recs.find(q => q.art === '22L3900').parts.filter(p => /^lever/.test(p)).length === 2, 'HL top lever set: two levers');
    // the cap is put over its mechanism: the same centre of the boxes
    inj('blum-20k2c00tn6');
    const hks = mk(1500, { lift: 'hks', liftArt: '20K2C00T06', handle: 'push' });
    const m2 = cwMeshes(hks).filter(m => /20K2C00TN6/.test(m.tag || ''));
    const mech = m2.filter(m => /Силовой механизм/.test(m.tag)),
      cap = m2.filter(m => /Заглушка/.test(m.tag));
    ok(mech.length && cap.length, 'HK-S set: mechanism and cap are drawn: ' + mech.length + ' / ' + cap.length);
    ok(!m2.some(m => /Элемент брендинга/.test(m.tag)), 'the brand plate is not drawn');
    const bm = box(mech),
      bc = box(cap);
    for (let a = 0; a < 3; a++) near((bm[a] + bm[a + 3]) / 2, (bc[a] + bc[a + 3]) / 2, 25, 'cap over mechanism, axis ' + a); // the two sections / the two panels: the centres of all units
    ok(bm[3] - bm[0] < 1000 && bm[5] - bm[2] < 160 + 40, 'the unit is a unit, not an exploded set: ' + bm.map(Math.round));
    // ---- the table of the sizes in the knowledge base
    const kb = fs.readFileSync(path.join(ROOT, 'База знаний Контур', '10 Производители', 'Blum', 'Blum — AVENTOS, выбор подъёмника и сверка габаритов (av1).md'), 'utf8');
    const num = s => parseFloat(String(s).replace(',', '.'));
    const lines = kb.split('\n').filter(l => /^\| [0-9A-Z]/.test(l) && l.split('|').length >= 10);
    const T = {};
    for (const l of lines) {
      const c = l.split('|').map(s => s.trim());
      if (/^(lift|liftfix|legrabox)$/.test(c[2])) T[c[1]] = c;
    }
    ok(Object.keys(T).length === 100, 'the table has 100 rows: ' + Object.keys(T).length);
    let compared = 0;
    const b3 = new Set([3, 4].flatMap(n => JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', `blum-3dw-batch${n}.json`), 'utf8')).map(t => t[0]))); // batches 3 and 4 (bl4, bl5): tests 1890, 1997
    // batch 1 only: the LEGRABOX models of batch 2 (bl2, bl3: drawer sets 77x, accessories ZA7 / ZC7 / ZV7 / ZS7) are not in the table of av1, their check is tests 1448 / 1449
    for (const r of built.recs.filter(q => /^(lift|liftfix|legrabox)$/.test(q.type) && q.brand === 'Blum' && !/^(77[03]|Z[ACVS]7)/.test(q.art) && !b3.has(q.art))) {
      const c = T[r.art];
      ok(c, 'row of ' + r.art);
      ok(c[2] === r.type, 'type of ' + r.art);
      const got = [r.bbox[3] - r.bbox[0], r.bbox[4] - r.bbox[1], r.bbox[5] - r.bbox[2]];
      for (let i = 0; i < 3; i++) near(num(c[3 + i]), got[i], 0.5, `size ${'XYZ'[i]} of ${r.art} in the table`);
      ok(/совпало|расхождение|в каталоге нет|косвенно/.test(c[9]), 'the verdict of ' + r.art);
      if (c[7] !== '—') {
        compared++;
        near(num(c[8]), 0, 1, 'the difference with the catalogue of ' + r.art);
        ok(c[9].startsWith('совпало'), 'verdict ' + r.art);
      }
    }
    ok(compared === 2, 'two articles are compared with the catalogue values: ' + compared);
    // the catalogue values against the models: the rod 1076 mm, the section of the connector parts Ø20
    const rod = built.recs.find(q => q.art === '22Q1076U');
    near(rod.bbox[3] - rod.bbox[0], 1076, 1, 'the rod length against the catalogue (p. 40)');
    const conn = JSON.parse(fs.readFileSync(path.join(ROOT, 'models', 'src', 'furniture', 'lift', 'blum-22q080z', 'model.json'), 'utf8')).parts.find(p => p.id === 'connector');
    const bx = conn.select.box,
      sz = [bx[1] - bx[0] - 1, bx[3] - bx[2] - 1, bx[5] - bx[4] - 1].sort((a, b) => a - b);
    near(sz[0], 20, 1, 'the connector section against Ø20,0 (p. 40)');
    near(sz[1], 20, 1, 'the connector section against Ø20,0 (p. 40)');
    // 20K5501: the file is millimetres (a plate of a hand, not 28 metres)
    const p5 = built.recs.find(q => q.art === '20K5501');
    ok(Math.max(p5.bbox[3] - p5.bbox[0], p5.bbox[4] - p5.bbox[1], p5.bbox[5] - p5.bbox[2]) < 60, '20K5501 is a small plate (mm)');
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL: ' + e.message);
    process.exitCode = 1;
  }
})();
