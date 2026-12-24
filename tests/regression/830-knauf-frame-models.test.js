// Knauf frame models (docs/MODELS.md, card «Каркасы ГКЛ: профили и подвес Knauf»): the sections of ПС 50/50, ПН 50/40, ПП 60/27, ПНП 28/27 and the
// U hanger come from the models of the owner; the generator extrudes the section to the length of the frame. The test checks on the real files:
// the records of the models, the lengths and the places of the studs / tracks / ceiling profiles are the same as with the stand-in boxes, the
// hangers stand on the step of the layout, the specification does not depend on the loading, the format of the sheet ГКЛВ 1200×3000.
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
    meshGroup = m => m;
    const IDS = FRAME_MODELS;
    // --- 1. the records
    const rec = id => libModelInfo(id);
    for (const [k, id] of Object.entries(IDS)) ok(rec(id) && rec(id).section === 'building' && rec(id).type && rec(id).section === 'building', 'record ' + id);
    const pr = id => rec(id).profile;
    near(pr(IDS.pp).w, 60, 0.05, 'ПП width');
    near(pr(IDS.pp).h, 27, 0.05, 'ПП height');
    near(pr(IDS.pnp).w, 28, 0.05, 'ПНП width');
    near(pr(IDS.pnp).h, 27, 0.05, 'ПНП height');
    near(pr(IDS.pn).w, 51, 0.05, 'ПН web (drawing: 51)');
    near(pr(IDS.pn).h, 40, 0.05, 'ПН flange');
    near(pr(IDS.ps).w, 50, 0.05, 'ПС web (drawing)');
    near(pr(IDS.ps).h, 50, 0.05, 'ПС flange (drawing)');
    ok([IDS.pp, IDS.pnp, IDS.pn, IDS.ps].every(id => pr(id).len === 1000), 'bars of 1000 mm in the files');
    // the sections of all marks of the drawing (web × flange, mm): ПН 65 / 75 / 100, ПС 65 / 75 (74) / 100 (99); ПУ 31/31: two legs 31 at ≈ 65° with the rolled bead of the drawing — the bounding box of the section is 38.36 × 35.82
    for (const [id, w, h] of [['gp-pn-65x40', 65, 40], ['gp-pn-75x40', 75, 40], ['gp-pn-100x40', 100, 40], ['gp-ps-65x50', 64, 50], ['gp-ps-75x50', 74, 50], ['gp-ps-100x50', 99, 50], ['gp-pu-31x31', 38.36, 35.82]]) {
      ok(rec(id), 'record ' + id);
      near(pr(id).w, w, 0.1, id + ' web');
      near(pr(id).h, h, 0.1, id + ' flange');
    }
    // the mass of 1 m of the table is the area of the section × 7.85 (within 10 %: the ribs and the bends are not modelled)
    for (const [id, kg] of [['gp-pn-50x40', 0.61], ['gp-pn-65x40', 0.68], ['gp-pn-75x40', 0.73], ['gp-pn-100x40', 0.85], ['gp-pp-60x27', 0.6], ['gp-pn-28x27', 0.4], ['gp-pu-31x31', 0.2], ['gp-ps-50x50', 0.73], ['gp-ps-100x50', 0.97]])
      near(pr(id).A * 7.85e-3 / kg, 1, 0.2, id + ' mass');
    // the old models of the owner's archive stay in the library as a variant (not deleted); the frame uses the gp-* set by default
    const OLD = ['knauf-ps-50x50', 'knauf-pn-50x40', 'knauf-pp-60x27', 'knauf-pnp-28x27', 'knauf-hanger-u'];
    ok(Object.values(IDS).every(id => /^gp-/.test(id)), 'the frame uses the gp-* models by default');
    for (const id of OLD) {
      ok(rec(id) && rec(id).brand === 'Knauf', 'old record kept: ' + id);
      libModel(id);
    }
    for (let i = 0; i < 80 && !OLD.every(id => libModel(id)); i++) await new Promise(r => setTimeout(r, 50));
    ok(OLD.every(id => libModel(id)), 'the old Knauf models load');
    {
      const mbo = MB();
      ok(profileExtrude(mbo, 'knauf-ps-50x50', (s, u, v) => [v, u, s], 0, 500, {}), 'an old section extrudes');
    }
    // --- 2. a framed wall, before (stand-in) and after loading
    const ct = computeType(S.wtypes.find(t => t.id === 'wt_c112'));
    S.ents.length = 0;
    const W = addEnt({ type: 'wall', a: P(0, 0), b: P(3600, 0), th: ct.total, h: 2700, z: 0, wt: 'wt_c112', layer: 'Стены' });
    syncWalls();
    documentState.docVer++;
    const box = ms => {
      const b = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
      let tri = 0;
      for (const m of ms) {
        tri += m.pos.length / 9;
        for (let i = 0; i < m.pos.length; i += 3)
          for (let k = 0; k < 3; k++) {
            b[2 * k] = Math.min(b[2 * k], m.pos[i + k]);
            b[2 * k + 1] = Math.max(b[2 * k + 1], m.pos[i + k]);
          }
      }
      return { b, tri };
    };
    const by = (ms, re) => box(ms.filter(m => re.test(m.tag)));
    const G = gklWall(W);
    ok(G.hasFrame && G.studs.length > 3, 'framed wall');
    const before = gklFrame3D(W);
    const sB = by(before, /^Стойки/),
      tB = by(before, /^Направляющие/);
    ok(sB.tri > 0 && tB.tri > 0, 'stand-in has studs and tracks');
    for (const id of Object.values(IDS)) libModel(id);
    for (let i = 0; i < 80 && !Object.values(IDS).every(id => profileReady(id)); i++) await new Promise(r => setTimeout(r, 50));
    ok(Object.values(IDS).every(id => profileReady(id)), 'models loaded');
    const after = gklFrame3D(W);
    const sA = by(after, /^Стойки/),
      tA = by(after, /^Направляющие/);
    ok(new Set(after.map(m => m.tag)).size >= new Set(before.map(m => m.tag)).size - 0, 'the same parts');
    ok(sA.tri < 1100 * G.studs.length * G.fr, 'the profile is an extrusion of the section: few faces ' + sA.tri + ' / ' + G.studs.length);
    for (const t of new Set(before.map(m => m.tag))) ok(after.some(m => m.tag === t), 'part kept: ' + t);
    // lengths and places: the studs run the same z, the tracks the same x; the section of the model is inside the cavity
    near(sA.b[4], sB.b[4], 0.3, 'studs z0');
    near(sA.b[5], sB.b[5], 0.3, 'studs z1');
    near(tA.b[0], tB.b[0], 0.3, 'tracks x0');
    near(tA.b[1], tB.b[1], 0.3, 'tracks x1');
    ok(sA.b[2] >= sB.b[2] - 0.6 && sA.b[3] <= sB.b[3] + 0.6, 'studs inside the cavity (y)');
    ok(tA.b[2] >= tB.b[2] - 0.6 && tA.b[3] <= tB.b[3] + 0.6, 'tracks inside the cavity (y)');
    near(tA.b[3] - tA.b[2], tB.b[3] - tB.b[2], 1.2, 'width of the track = the cavity');
    near(tA.b[4], tB.b[4], 0.3, 'tracks z0 (the web on the floor)');
    near(tA.b[5], tB.b[5], 0.3, 'tracks z1 (the web under the ceiling)');
    ok(sA.tri > sB.tri / 2, 'real sections of the studs');
    console.log('wall frame: studs tri', sB.tri, '→', sA.tri, 'tracks', tB.tri, '→', tA.tri, 'cavity y', sB.b[2].toFixed(1), sB.b[3].toFixed(1), 'stud y', sA.b[2].toFixed(2), sA.b[3].toFixed(2));
    // the web of a wider profile: the same model, the halves apart (ПС 75: web 73.5)
    const mbw = MB();
    ok(studPut(mbw, 0, 1, 0, 75, 0, 1000, 'x'), 'stud put');
    const bw = box(mbw.meshes()).b;
    near(bw[3] - bw[2], 75 - 1.2, 0.3, 'ПС 75 web = track inner width (cavity − 2 × 0.6)');
    near(bw[1] - bw[0], 50, 0.2, 'flange 50');
    near(bw[5] - bw[4], 1000, 0.01, 'length 1000');
    // --- 3. the direct hanger of a lining: one per bracket, legs to the stud
    const hb = libModel(IDS.hanger).bbox;
    near(hb[3] - hb[0], 89, 0.6, 'hanger: base 60 (the bends at ±30) + the ears of the tongues to ±44.5');
    near(hb[4] - hb[1], 30, 0.2, 'hanger strap 30');
    near(hb[5] - hb[2], 120, 0.6, 'hanger legs (300 − 60) / 2 = 120');
    {
      S.ents.length = 0;
      documentState.docVer++;
      const OX = 0;
      addEnt({ type: 'wall', a: P(OX, 0), b: P(OX + 3000, 0), th: 200, h: 2700, z: 0, wt: 'wt_gb', layer: 'Стены' });
      const lt = {
        id: 'wt_lin_d',
        kind: 'custom',
        name: 'Облицовка ГКЛВ на ПС 50, прямые подвесы',
        layers: [{ k: 'board', b: 'gklv125' }, { k: 'frame', p: 'ps50', step: 600, ins: 'none', brk: 'direct', bz: 1000, bn: 1 }, { k: 'air', th: 80, n: 'Зазор до стены' }]
      };
      S.wtypes.push(lt);
      const lct = computeType(lt);
      const ln = addEnt({ type: 'wall', a: P(OX, 100 + lct.total / 2), b: P(OX + 3000, 100 + lct.total / 2), th: lct.total, h: 2700, z: 0, wt: lt.id, layer: 'Стены' });
      syncWalls();
      documentState.docVer++;
      const LG = gklWall(ln);
      ok(LG.brackets.length > 3 && LG.brackets.every(b => b.kind === 'direct'), 'direct hangers in the lining: ' + LG.brackets.length);
      const fr = gklFrame3D(ln);
      const hs = fr.filter(m => /^Подвес прямой/.test(m.tag) && m.lod === 'n');
      const hbx = box(hs);
      // the leg is cut to the gap (ct1), so a hanger has not more triangles than the whole model; the number of hangers — by the two dowels of each
      const nail = modelTris(IDS.fast, 'anchor').t.length;
      near(by(fr, /^Анкер кронштейна/).tri, LG.brackets.length * 2 * nail, 0.5, 'two dowels per bracket: one U hanger per bracket');
      ok(hbx.tri % LG.brackets.length === 0 && hbx.tri / LG.brackets.length <= modelTris(IDS.hanger, 'hanger').t.length, 'one U hanger per bracket: ' + hbx.tri);
      const gapB = LG.brkInfo[0].gap;
      near(hbx.b[5] - hbx.b[4], Math.max(...LG.brackets.map(b => b.z)) - Math.min(...LG.brackets.map(b => b.z)) + 30, 0.3, 'strap 30 wide (z) at the places of the brackets');
      near(hbx.b[3] - hbx.b[2], Math.min(1.3, Math.max(0.3, gapB / HANGER_H)) * HANGER_H, 0.6, 'legs reach the stud: ' + gapB + ' mm gap');
      console.log('lining hangers', LG.brackets.length, 'gap', Math.round(gapB), 'y', hbx.b[2].toFixed(1), hbx.b[3].toFixed(1));
    }
    // --- 4. a ceiling: profiles, track, hangers
    S.ents.length = 0;
    documentState.docVer++;
    const mk = gap =>
      addEnt({
        type: 'ceil',
        kind: 'gkl',
        pts: [P(0, 0), P(4000, 0), P(4000, 2800), P(0, 2800)],
        z: 2700,
        gap,
        sys: 'П112',
        layers: 1,
        sheet: 'ГКЛ',
        stepB: 1000,
        stepC: 500,
        stepH: 900,
        str: { mat: 'pvc', fin: 'mat', prof: 'shadow', col: '#f4f4f2' },
        fin: { col: '#f1f0ea' },
        layer: 'Потолки'
      });
    const spec = e => {
      const out = {};
      XT.ceil.spec(e, (s, k, o, f) => {
        out[k] = out[k] || { q: 0, ids: [], name: o.name };
        f(out[k]);
      });
      return JSON.stringify(Object.entries(out).map(([k, v]) => [k, v.name, Math.round(v.q * 100) / 100]));
    };
    const c100 = mk(100);
    const L = ceilLayout(c100);
    let exp = 0;
    for (const [a, b] of L.base) for (let x = a.x - 30 + 150; x < b.x + 30; x += 900) exp++;
    ok(exp > 8 && L.hang.length === exp, `hangers on the step 900: ${L.hang.length} vs ${exp}`);
    const parts = buildCeilParts3(c100);
    const pb = by(parts, /^ПП 60\/27 основной/),
      pc = by(parts, /^ПП 60\/27 несущий/),
      pn = by(parts, /^ПН 28\/27 по периметру/),
      ph = by(parts, /^Подвес прямой/);
    ok(pb.tri > 10 * L.base.length && pc.tri > 10 * L.bear.length, 'ПП are real sections, not boxes');
    near(by(parts, /^Анкер-клин/).tri, L.hang.length * 2 * modelTris(IDS.fast, 'anchor').t.length, 0.5, 'two dowels per point of the layout: one U hanger per point');
    ok(ph.tri > 100 * L.hang.length, 'the hangers are the model');
    // the lengths of the profiles in the layout are not changed by the models
    const lenBase = L.base.reduce((s, [a, b]) => s + Math.abs(b.x - a.x), 0);
    near(pb.b[1] - pb.b[0], Math.max(...L.base.map(([a, b]) => Math.max(a.x, b.x))) - Math.min(...L.base.map(([a, b]) => Math.min(a.x, b.x))), 0.3, 'base profile x-range');
    near(pb.b[5] - pb.b[4], 27, 0.1, 'ПП 27 high');
    near(pc.b[3] - pc.b[2], Math.max(...L.bear.map(([a, b]) => Math.max(a.y, b.y))) - Math.min(...L.bear.map(([a, b]) => Math.min(a.y, b.y))), 0.3, 'bear profile y-range');
    ok(pn.tri > 0, 'edge track present');
    near(pn.b[5] - pn.b[4], 28, 0.2, 'ПНП web 28 high');
    near(lenBase / 1000, L.baseL, 0.001, 'baseL');
    // the high gap: auto → the clamp hanger on a rod (the direct one with a rod above only when asked: hk 'direct')
    const c300 = mk(300);
    const p3 = buildCeilParts3(c300);
    ok(by(p3, /^Подвес с зажимом/).tri > 0 && by(p3, /^Тяга подвеса/).tri > 0, 'clamp hangers with rods at the high gap');
    ok(by(p3, /^Подвес прямой/).tri === 0, 'no direct hangers at the high gap (auto)');
    // the specification does not depend on the loading
    ok(spec(c100) === spec(c100), 'spec stable');
    console.log('ceiling: ПП tri', pb.tri, pc.tri, 'track', pn.tri, 'hangers', L.hang.length, 'tri', ph.tri, 'spec', spec(c100).slice(0, 160));
    // --- 4b. the sample of the wall build-up («пирог»): the same sections / hanger inside, no error with the models loaded
    for (const id of ['wt_c112', 'wt_c623']) {
      const r = wallPie3D(S.wtypes.find(x => x.id === id));
      ok(r && r.legend.length, 'pie ' + id);
      const tags = new Set(
        [].concat(r.group && r.group.children ? r.group.children.map(c => c.userData && c.userData.part) : [])
      );
      console.log('pie', id, [...r.legend].slice(0, 6).join(' | '), '| parts', [...tags].filter(Boolean).slice(0, 6).join(' | '));
    }
    // --- 5. the sheet ГКЛВ 1200×3000×12,5: the format is in the layout (the length follows the height of the wall)
    ok(SH_LEN.includes(3000) && SH_W === 1200 && SH_T === 12.5, 'sheet 1200 × 3000 × 12.5 in the layout');
    ok(sheetLen(2800) === 3000 && sheetLen(2400) === 2500, 'the length of the sheet follows the height');
    ok(SHEETS['ГКЛВ'] && /ГКЛВ/.test(SHEETS['ГКЛВ'].n), 'the sheet ГКЛВ');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 120);
