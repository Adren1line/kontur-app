// ct1: the parts of the frame of a plasterboard ceiling as they stand in place and light. The limits of the owner (2026-12-24, triangles near, with the screws): the crab 700, the
// direct hanger 500, the clamp with its rod 400; the section of ПП and ПС not more than 40 points, ПН 12–16; the middle stage up to 80. The placement: the ears of the crab go down
// the flanges, its latches stand inside the profile, the leg of the hanger ends at the web, the screws go through the holes of the leg into the flange, the hooks of the two-level
// connector are under the lips of the lower profile. The layout, the counts and the specification are the same as before the change.
setTimeout(async () => {
  try {
    const path = require('path');
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const built = require(path.join(__dirname, '..', '..', 'tools', 'models.js')).buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    libState.fetcher = id => Promise.resolve(ab(built.models.find(m => m.id === id).file));
    meshGroup = m => m;
    const F = FRAME_MODELS,
      ids = [...Object.values(F), ...Object.values(PS_BY_W), ...Object.values(PN_BY_W)];
    const st = [];
    const mk = (sys, gap, x = {}) => addEnt({ type: 'ceil', kind: 'gkl', pts: [P(0, 0), P(5860, 0), P(5860, 3860), P(0, 3860)], z: 2600, gap, sys, layers: 1, sheet: 'ГКЛ', stepB: 1000, stepC: 500, stepH: 900,
      str: { mat: 'pvc', fin: 'mat', prof: 'shadow', col: '#f4f4f2' }, fin: { col: '#f1f0ea' }, layer: 'Потолки', ...x });
    S.ents.length = 0;
    // before the models arrive: the stand-in boxes, no error
    st.push(buildCeilParts3(mk('П113', 100)).length);
    ok(st[0] > 2, 'the stand-ins are drawn before the models arrive');
    ids.forEach(id => libModel(id));
    for (let i = 0; i < 100 && !ids.every(id => libModel(id)); i++) await new Promise(r => setTimeout(r, 50));
    ok(ids.every(id => libModel(id)), 'all the models load');
    // --- 1. the weight
    const n = (id, ...ps) => ps.reduce((a, p) => a + modelTris(id, p).t.length, 0);
    const ln = n(F.fast, 'ln');
    const W = { crab: n(F.crab, 'crab', 'screws'), hanger: n(F.hanger, 'hanger') + 4 * ln, clamp: n(F.clamp, 'plate', 'spring') + n(F.rod, 'eye') + 24, cross2: n(F.cross2, 'cross') };
    ok(W.crab <= 500 && W.hanger <= 500 && W.clamp <= 400 && W.cross2 <= 400, 'the limits near: ' + JSON.stringify(W));
    for (const k of ['crab', 'hanger', 'clamp', 'rod', 'cross2']) ok(n(F[k], 'mid') <= 80, 'the middle stage of ' + k + ': ' + n(F[k], 'mid'));
    const pts = id => libModel(id).profile.loops.reduce((a, l) => a + l.length, 0);
    for (const id of [...Object.values(PS_BY_W), F.pp]) ok(pts(id) <= 40, id + ' points: ' + pts(id));
    for (const id of [...Object.values(PN_BY_W), F.pnp]) ok(pts(id) >= 12 && pts(id) <= 16, id + ' points: ' + pts(id));
    // the opening between the lips of ПП 60/27 is 48: the size of the latches of the crab at the plate
    const bb = ms => {
      const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (const m of ms) for (let i = 0; i < m.pos.length; i++) ((b[i % 3] = Math.min(b[i % 3], m.pos[i])), (b[3 + (i % 3)] = Math.max(b[3 + (i % 3)], m.pos[i])));
      return b;
    };
    const tri = ms => ms.reduce((a, m) => a + m.pos.length / 9, 0);
    const put = fn => {
      const mb = MB();
      ok(fn(mb) !== false, 'placed');
      return mb.meshes();
    };
    // --- 2. the crab: the plate on the flange edges (z = 0), the ears down outside the flanges ±30, the latches inside
    {
      const ms = put(mb => crabPut(mb, 0, 0, 0)),
        c = ms.filter(m => m.lod === 'n' && /краб/.test(m.tag));
      const b = bb(c);
      near(b[3] - b[0], 148, 0.1, 'crab 148');
      near(b[2], -13.8, 0.1, 'the ears are bent down along the flange');
      ok(b[5] < 2, 'nothing flat sticks out above the plate');
      const v = c[0].pos;
      for (let i = 0; i < v.length; i += 3)
        if (v[i + 2] < -0.9 && Math.abs(v[i]) > 38.6) ok(Math.abs(v[i + 1]) <= 29.01 || Math.abs(v[i + 1]) >= 30, 'no metal of the crab in the flange of the profile: ' + [v[i], v[i + 1], v[i + 2]]);
      ok(tri(ms.filter(m => /Шуруп/.test(m.tag))) === 8 * ln, '8 screws, one in each ear');
      ok(ms.every(m => m.lodQ && m.lodC) && ms.some(m => m.lod === 'm'), 'the stages near and middle of one cell');
      ok(!put(mb => crabPut(mb, 0, 0, 0, { screws: false })).some(m => /Шуруп/.test(m.tag)), 'the punch tool: no screws');
    }
    // --- 3. the direct hanger: the leg is cut at the web, the screws are in its holes and on the flange
    for (const len of [40, 60, 87.5, 110, 120]) {
      const ms = put(mb => hangerPut(mb, [0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], { w: 60.4, len, fix: 'Анкер', screws: 27 }));
      const h = ms.filter(m => m.lod === 'n' && /^Подвес/.test(m.tag)),
        s = ms.filter(m => /Шуруп/.test(m.tag));
      near(bb(h)[5], len, 0.01, 'the leg reaches the web and not lower, gap ' + len);
      if (len >= 60) {
        ok(tri(s) === 4 * ln, 'two screws in each leg, gap ' + len + ': ' + tri(s) / ln);
        const b = bb(s);
        ok(b[2] > len - 27 && b[5] < len, 'the screws are on the flange, gap ' + len + ': ' + [b[2], b[5]]);
        near(-b[0], 30.2 + 1 + 2.4, 0.05, 'the heads are outside the legs');
      }
      ok(tri(h) + tri(s) <= 500, 'the hanger with screws: ' + (tri(h) + tri(s)));
    }
    // --- 4. ceilings: counts by the layout, the same specification with and without the models of the parts
    for (const [sys, gap] of [['П113', 100], ['П112', 100], ['П113', 450], ['П112', 450]]) {
      const e = mk(sys, gap),
        L = ceilLayout(e),
        ms = buildCeilParts3(e),
        N = re => tri(ms.filter(m => re.test(m.tag) && m.lod === 'n'));
      ok(L.cross.length === 48 && L.hang.length === 28, 'the layout is not changed: ' + L.cross.length + ' / ' + L.hang.length);
      if (sys === 'П113') near(N(/краб/), 48 * n(F.crab, 'crab'), 0, 'a crab on every crossing');
      else near(N(/двухуровневый/), 48 * n(F.cross2, 'cross'), 0, 'a two-level connector on every crossing');
      const z0 = bb(ms.filter(m => /ПП 60\/27 несущий/.test(m.tag) && m.lod === 'n'))[2];
      if (sys === 'П112') {
        const b = bb(ms.filter(m => /двухуровневый/.test(m.tag) && m.lod === 'n'));
        ok(b[2] > z0 + 5 && b[2] < z0 + 27 - 3.4, 'the hooks are inside the lower profile, under its lips: ' + (b[2] - z0));
        near(b[5], z0 + 54 + 0.9 + 2, 0.05, 'the connector holds the upper profile from above (its spring tongue is the highest)');
      }
      if (gap === 100) ok(!ms.some(m => /Тяга/.test(m.tag)) && N(/^Подвес прямой/) > 0, 'direct hangers');
      else ok(N(/зажимом/) === 28 * n(F.clamp, 'plate', 'spring') && N(/Тяга/) === 28 * (n(F.rod, 'eye') + 24), 'clamps with rods: ' + N(/Тяга/) / 28);
      const total = tri(ms.filter(m => m.lod === 'n'));
      ok(total < 45000, `${sys} ${gap}: the ceiling near ${total}`);
      // the places where the layout puts a hanger onto a connector (a question to the owner, the layout is not changed)
      const half = sys === 'П113' ? 74 + 15 : 29 + 15;
      const hit = L.hang.filter(h => L.cross.some(q => Math.abs(q.y - h.y) < 1 && Math.abs(q.x - h.x) < half)).length;
      console.log(sys, gap, 'near', total, 'middle', tri(ms.filter(m => m.lod === 'm')), 'hangers on a connector', hit, 'of', L.hang.length);
    }
    ok(partCat('Соединитель двухуровневый') === 'frame' && partCat('Тяга подвеса с ушком') === 'frame' && partCat('Шуруп LN 9') === 'fix', 'the categories of the parts');
    // --- 5. a section with a point on its axis (ПС 50) keeps it there when the web is widened
    {
      const mb = MB();
      studPut(mb, 0, 1, 0, 54, 0, 100, 'x');
      const m = mb.meshes().find(q => q.lod === 'n');
      let mid = 0;
      for (let i = 0; i < m.pos.length; i += 3) if (Math.abs(m.pos[i + 1] - 27) < 0.01) mid++;
      ok(mid > 0, 'the rib of the web stays in the middle');
    }
    console.log('weights', JSON.stringify(W), 'ALL OK');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 120);
