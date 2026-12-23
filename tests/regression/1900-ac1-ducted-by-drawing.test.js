// Ducted indoor units by the drawings of the manufacturers (Midea MTIU / MTI FNXD0, AUX ALLD / ALMD, Haier AD…S2PS1FA): the outlets, the unions, the rods and the body by the
// tables of the drawings, the ducts, the pipes and the rods come exactly to them; a unit of a project made before v59.261 keeps its ports and its ducts.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, m, t = 0.11) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 500));
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const all = baker.findModels(path.join(ROOT, 'models', 'src')).filter(k => k.json.type === 'acduct');
    for (const x of all) libModelInject(x.json.id, kmbDecode(ab(baker.buildModel(x.dir, x.json).kmb)));
    const setProp = (e, p, v) => {
      const tok = XT[e.type].portsOf ? XT[e.type].portsOf(e) : null;
      setPathX(e, p, v);
      if (XT[e.type].onSet) XT[e.type].onSet(e, p, v);
      if (tok && XT[e.type].followPorts) XT[e.type].followPorts(e, tok);
      documentState.docVer++;
    };
    const specRows = () => {
      const rows = [];
      for (const e of S.ents) if (XT[e.type] && XT[e.type].spec) XT[e.type].spec(e, (s_, k, init) => rows.push(init.name));
      return rows;
    };
    lvCur().h = 3400;
    const lay = ensureLayer('Кондиционирование');
    const clean = () => {
      S.ents.length = 0;
      documentState.docVer++;
    };
    const mk = o => addEnt({ type: 'ac', kind: 'duct', cap: 3.5, p: P(1000, 5000), rot: 0, z: 2500, drain: 'sewer', route: [], layer: lay, ...o });
    const set = (e, m) => {
      setProp(e, 'model', m);
      e.z = 2500;
      return e;
    };
    /** Extents by tag in the local frame: rot = 0 → x = X − p.x, y = p.y − Y, z = Z − z of the unit; vol — the signed volume in the world. */
    const ext = e => {
      const mb = MB();
      acBuild(e, mb);
      const T = {};
      for (const m of mb.meshes()) {
        const t = (T[m.tag] = T[m.tag] || { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], vol: 0, n: 0 });
        const v = [];
        for (let i = 0; i < m.pos.length; i += 3) {
          const q = [m.pos[i] - e.p.x, e.p.y - m.pos[i + 1], m.pos[i + 2] - acZ(e)];
          v.push([m.pos[i], m.pos[i + 1], m.pos[i + 2] - acZ(e)]);
          for (let k = 0; k < 3; k++) (t.lo[k] = Math.min(t.lo[k], q[k])), (t.hi[k] = Math.max(t.hi[k], q[k]));
        }
        const ix = m.idx || m.index || v.map((_, i) => i);
        for (let i = 0; i < ix.length; i += 3) {
          const [a, b, c] = [v[ix[i]], v[ix[i + 1]], v[ix[i + 2]]];
          t.vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
          t.n++;
        }
      }
      return T;
    };
    // --- the tables of the drawings, typed from the sheets: Midea A B C D E F G H I J K L M H1 H2 W1 W2
    const M12 = [700, 200, 506, 450, 137, 537, 30, 152, 599, 186, 50, 741, 360, 84, 140, 84, 84],
      M18 = [880, 210, 674, 600, 140, 706, 50, 136, 782, 190, 50, 920, 508, 78, 148, 88, 112],
      M24 = [1100, 249, 774, 700, 140, 926, 50, 175, 1001, 228, 50, 1140, 598, 80, 150, 130, 155],
      M30 = [1360, 249, 774, 700, 140, 1186, 50, 175, 1261, 228, 50, 1400, 598, 80, 150, 130, 155],
      M42 = [1200, 300, 874, 800, 123, 1044, 50, 227, 1101, 280, 50, 1240, 697, 80, 150, 185, 210];
    const midea = { 'midea-mtiu12': M12, 'midea-mtiu18': M18, 'midea-mti24': M24, 'midea-mti30': M30, 'midea-mti36': M30, 'midea-mti42': M42, 'midea-mti48': M42, 'midea-mti55': M42 };
    // AUX: A B C D E F G H I; Haier: A B C D E F G H I
    const aux = {
      'aux-h12': [700, 450, 532, 750, 412, null, null, 200, 110],
      'aux-h18': [890, 735, 652, 927, 510, 810, 250, 290, 202],
      'aux-h24': [890, 735, 652, 927, 510, 810, 250, 290, 202],
      'aux-h36': [890, 735, 652, 927, 510, 810, 250, 290, 183],
      'aux-h48': [1250, 735, 967, 1287, 510, 1175, 250, 290, 183],
      'aux-h60': [1250, 735, 967, 1287, 510, 1175, 250, 290, 183]
    };
    const H1 = [420, 892, 370, 850, 185, 640, 90, 760, 152],
      H2 = [420, 1212, 370, 1170, 185, 960, 90, 1080, 152];
    const haier = { 'haier-ad25p': H1, 'haier-ad35p': H1, 'haier-ad50p': H2, 'haier-ad71p': H2 };
    const U = {};
    for (const [k, t] of Object.entries(midea)) {
      const [A, B, C_, D, E, F, G, H, I, J, K, L, Mm, h1, h2, w1, w2] = t;
      U[k] = { w: A, h: B, body: D, C: C_, sup: [F, H], ret: [I, J], L, M: Mm, supx: A / 2 - E - F / 2, supz: G + H / 2, liq: [w1, h1], gas: [w2, h2], K };
    }
    for (const [k, [A, B, C_, D, E, F, G, H, I]] of Object.entries(aux)) U[k] = { w: A, h: H, body: B, sup: [C_, I], ret: F ? [F, G] : null, L: D, M: E };
    for (const [k, [A, B, C_, D, E, F, G, H, I]] of Object.entries(haier)) U[k] = { w: D, h: E, body: A, sup: [F, G], ret: [H, I], L: B, M: C_ };
    let n = 0;
    for (const [k, t] of Object.entries(U)) {
      clean();
      const e = set(mk({}), k),
        rec = acRec(e);
      ok(rec && e.cx === '1' && acExact(e) === rec, k + ': connected by its drawing');
      const D = acDim(e);
      near(D[0], t.w, k + ' width');
      near(D[2], t.h, k + ' height');
      near(rec.meta.d, D[1], k + ' depth of the catalogue = of the model');
      if (t.C) near(D[1], t.C, k + ' depth with the flanges');
      near(rec.meta.body[1] - rec.meta.body[0], t.body, k + ' body depth');
      const sp = acSpigots(e),
        s = sp.find(q => q.role === 'sup'),
        r = sp.find(q => q.role === 'ret');
      ok(s.w === t.sup[0] && s.hh === t.sup[1], `${k} supply ${s.w}×${s.hh}`);
      if (t.ret) ok(r.w === t.ret[0] && r.hh === t.ret[1], `${k} intake ${r.w}×${r.hh}`);
      const x = q => q.p[0] - e.p.x,
        y = q => e.p.y - q.p[1],
        z = q => q.p[2] - acZ(e);
      near(y(s), D[1] + 80, k + ' the insert in front of the supply');
      near(y(r), -80, k + ' the insert behind the intake');
      if (t.supx != null) near(x(s), t.supx, k + ' supply from the side of the connections (E)'), near(z(s), t.supz, k + ' supply from the bottom (G)');
      const X = ext(e);
      const f = X['Фланец подачи'];
      near(f.lo[0], x(s) - s.w / 2, k + ' flange of the model left', 0.6);
      near(f.hi[0], x(s) + s.w / 2, k + ' flange of the model right', 0.6);
      near(f.lo[2], z(s) - s.hh / 2, k + ' flange of the model bottom', 0.6);
      near(f.hi[2], z(s) + s.hh / 2, k + ' flange of the model top', 0.6);
      near(f.hi[1], D[1], k + ' tip of the flange', 0.6);
      const ins = X['Гибкая вставка на фланец блока'];
      near(ins.hi[1], D[1] + 68, k + ' insert up to the flange of the duct');
      near(ins.lo[1], 68 - 80, k + ' insert of the intake', 80);
      const c = X['Корпус (оцинкованный лист)'];
      near(c.hi[0] - c.lo[0], t.w, k + ' casing width', 0.4);
      near(c.hi[2], t.h, k + ' casing top', 1.1);
      ok(c.vol > 0 && X['Проушины подвеса'].vol > 0 && X['Гайки штуцеров'].vol > 0, k + ' faces look outside');
      // the rods stand in the slots, L × M
      const rod = X['Подвесы (шпильки М8)'];
      near(rod.hi[0] - rod.lo[0] - 8, t.L, k + ' rods across (L)', 0.5);
      near(rod.hi[1] - rod.lo[1] - 8, t.M, k + ' rods along (M)', 0.5);
      // pipes and cables
      const po = climPorts(e),
        pt = i => po.find(q => q.k === i);
      for (const [i, tag] of [
        ['liq', 'Штуцер жидкости'],
        ['gas', 'Штуцер газа']
      ]) {
        const q = pt(i),
          m = X[tag];
        near(m.hi[0], q.p.x - e.p.x, `${k} ${i} at the tip of its union`, 0.2);
        near((m.lo[1] + m.hi[1]) / 2, e.p.y - q.p.y, `${k} ${i} axis along`, 0.6);
        near((m.lo[2] + m.hi[2]) / 2, q.z - acZ(e), `${k} ${i} axis height`, 0.6);
        if (t[i]) near(rec.meta.body[1] - (e.p.y - q.p.y), t[i][0], `${k} ${i} W`), near(q.z - acZ(e), t[i][1], `${k} ${i} H`);
        ok(q.dir[0] > 0.99 && q.d === acPipes(e)[i === 'liq' ? 2 : 3], `${k} ${i} direction and Ø ${q.d}`);
      }
      const dr = X['Дренажный патрубок'];
      near(dr.hi[0], pt('drain').p.x - e.p.x, k + ' drain at the connection side', 0.2);
      setProp(e, 'drs', 'far');
      near(climPorts(e).find(q => q.k === 'drain').p.x - e.p.x, dr.lo[0], k + ' drain at the other side', 0.2);
      setProp(e, 'drs', '');
      setProp(e, 'drain', 'pump');
      const pm = ext(e)['Патрубок дренажного насоса'];
      ok(pm && !X['Патрубок дренажного насоса'], k + ' spigot of the pump only with the pump');
      near(climPorts(e).find(q => q.k === 'drain').z - acZ(e), (pm.lo[2] + pm.hi[2]) / 2, k + ' drain at the pump', 0.4);
      // all the triangles of the unit as drawn
      const tri = Object.entries(ext(e)).reduce((a, [, v]) => a + v.n, 0);
      ok(tri < 12000, `${k}: ${tri} triangles`);
      // bottom intake
      if (acdPort(rec, 'retb')) {
        setProp(e, 'rin', 'bot');
        const b = acSpigots(e).find(q => q.role === 'ret');
        ok(b.dir[2] === -1 && Math.abs(b.p[2] - acZ(e) + 80) < 0.1, k + ' the bottom intake looks down');
        if (t.K) near(e.p.y - b.p[1], rec.meta.body[0] + t.K + t.ret[1] / 2, k + ' bottom intake (K)');
        const Y = ext(e);
        ok(Y['Рама забора снизу'] && !Y['Фланец забора'] && Y['Задняя панель (съёмная)'], k + ' the panels are swapped');
        // the chamber and the grille box touch the bottom, not the inside of the unit
        setProp(e, 'ret', 'cam');
        near(ext(e)['Камера забора с патрубками'].hi[2], 0, k + ' chamber under the unit');
        e.z = null; // behind the finished ceiling: 80 mm over it
        setProp(e, 'ret', 'grille');
        near(ext(e)['Короб возвратной решётки'].hi[2], 0, k + ' funnel under the unit');
        setProp(e, 'rin', '');
        e.z = 2500;
      }
      // chambers and boxes: no gap and no overlap with the flanges
      setProp(e, 'supply', 'cam');
      setProp(e, 'ret', 'cam');
      let Z = ext(e);
      near(Z['Камера подачи с патрубками'].lo[1], D[1], k + ' supply chamber at the flange');
      near(Z['Камера забора с патрубками'].hi[1], 0, k + ' intake chamber at the flange');
      for (const [ch, fl] of [
        ['Камера подачи с патрубками', f],
        ['Камера забора с патрубками', X['Фланец забора'] || f]
      ])
        for (const a of [0, 2]) ok(Z[ch].lo[a] <= fl.lo[a] + 0.3 && Z[ch].hi[a] >= fl.hi[a] - 0.3, `${k} ${ch} covers the flange`);
      setProp(e, 'supply', 'grille');
      setProp(e, 'ret', 'grille');
      e.z = null;
      Z = ext(e);
      near(Z['Камера статического давления (приток)'].lo[1], D[1], k + ' plenum at the flange');
      near(Z['Короб возвратной решётки'].hi[1], 0, k + ' box of the grille at the flange');
      ok(specRows().some(q => q.includes(AC_CAT[k].n)), k + ' in the specification');
      XT.ac.draw(e, '#fff', { sel: true }, false);
      ok(XT.ac.panel(e).length > 200, k + ' panel');
      n++;
    }
    ok(n === 18, 'units checked: ' + n);

    // --- the lines come exactly into the unions, the tubes do not meet
    for (const dir of [
      [1, 0],
      [0, 1],
      [0, -1]
    ]) {
      clean();
      const e = set(mk({ rot: 0.4, route: [], out: { p: P(1000 + 4000, 5000 + 1500), z: 2300, rot: 0 } }), 'midea-mtiu18');
      const L0 = acLead(e);
      const f = addEnt({ type: 'acl', kind: 'freon', ac: e.id, pts: [P(L0.p.x, L0.p.y), P(L0.p.x + dir[0] * 900, L0.p.y + dir[1] * 900)], z: L0.z, ins: 9, cable: true, layer: lay });
      documentState.docVer++;
      const { side, g, pp } = aclPair(f),
        a = side(-g, 0),
        b = side(g, 0);
      const li = acPortW(e, 'liq', -8),
        ga = acPortW(e, 'gas', -8);
      near(Math.hypot(a[0][0] - li.p.x, a[0][1] - li.p.y, a[0][2] - li.z), 0, 'the liquid tube starts in its union');
      near(Math.hypot(b[0][0] - ga.p.x, b[0][1] - ga.p.y, b[0][2] - ga.z), 0, 'the gas tube starts in its union');
      let m = 1e9;
      const pt = (q, i, t) => q[i].map((v, k) => v + (q[i + 1][k] - v) * t);
      for (let i = 0; i < a.length - 1; i++)
        for (let j = 0; j < b.length - 1; j++)
          for (let s = 0; s <= 20; s++)
            for (let t = 0; t <= 20; t++) {
              const p = pt(a, i, s / 20),
                q = pt(b, j, t / 20);
              m = Math.min(m, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
            }
      ok(m > (pp[2] + pp[3]) / 2 + 9, `the tubes do not meet (${dir}): ${m.toFixed(1)} mm`);
      ok(XT.acl.build3(f), '3D of the line');
    }
    // «Развести фреон и дренаж»: the lines start at the unit
    clean();
    const e2 = set(mk({ route: [P(3000, 4600)], out: { p: P(5000, 4600), z: 2300, rot: 0 } }), 'midea-mtiu18');
    e2.drain = 'sewer';
    const R0 = acLineSet(e2).off(-14, 0)[0],
      LI = acPortW(e2, 'liq', -8);
    near(Math.hypot(R0[0] - LI.p.x, R0[1] - LI.p.y, R0[2] - LI.z), 0, 'the built-in line set starts in the union');
    acSplitLines(e2);
    const dl = S.ents.find(l => l.type === 'acl' && l.kind === 'drain'),
      dp = acPortW(e2, 'cond');
    near(Math.hypot(dl.pts[0].x - dp.p.x, dl.pts[0].y - dp.p.y, dl.z - dp.z), 0, 'the drain starts at its outlet');
    ok(dl.mat === 'pvc25', 'the drain Ø25');

    // --- a project made before: no «cx» — the ports, the sizes and the ducts are where they were (figures of v59.259)
    clean();
    const old = mk({ model: 'midea-mtiu12', cap: 3.52, flow: 600, out: { p: P(-3000, 5000), z: 2300, rot: 0 } });
    delete old.cx;
    const so = acSpigots(old),
      q1 = so.find(q => q.role === 'sup'),
      q2 = so.find(q => q.role === 'ret');
    ok(q1.w === 520 && q1.hh === 140 && q2.w === 520 && q2.hh === 150, 'the old flanges 520×140 / 520×150');
    near(q1.p[0], 1000, 'old supply x');
    near(q1.p[1], 5000 - 586, 'old supply y');
    near(q1.p[2], 2600, 'old supply z');
    near(q2.p[1], 5080, 'old intake y');
    const du = addEnt({ type: 'duct', shape: 'rect', w: 520, hh: 140, d: 270, pts: [P(q1.p[0], q1.p[1]), P(1000, 2000)], z: 2600, sys: q1.sys, mat: 'Оцинкованная сталь', ins: 0, layer: lay });
    documentState.docVer++;
    ok(hvPorts(old).length === 1, 'the duct is on the old unit');
    near(acPorts(old).freon.p.x, 1000 - 350 - 40, 'old refrigerant at the old side');
    const Xo = ext(old);
    ok(Xo['Проушины подвеса'], 'the old unit is shown with the model');
    const io = Xo['Гибкая вставка на фланец блока'];
    near(io.hi[1], 506 + 68, 'the insert of the old unit reaches its duct');
    ok(io.lo[0] < 293.5 - 537 + 1.1 - 80 + 80 && Xo['Фланец подачи'].hi[1] >= io.lo[1], 'the insert starts at the flange of the model');
    ok(XT.ac.panel(old).includes('как в проекте'), 'the property «Проёмы и подключения»');
    ok(old.cx === undefined && old.sw === 520, 'the panel does not change the connection');
    ok(acChecks(old).some(c => /537×152/.test(c[1])), 'the remark with the figures of the drawing');
    // turned to the drawing: the duct follows
    setProp(old, 'cx', '1');
    const q3 = acSpigots(old).find(q => q.role === 'sup');
    ok(q3.w === 537 && q3.hh === 152, 'the flange of the drawing');
    near(Math.hypot(du.pts[0].x - q3.p[0], du.pts[0].y - q3.p[1]), 0, 'the duct comes to the new flange');
    ok(du.w === 537 && du.hh === 152, 'and takes its section');
    // an entry without a drawing and a fan coil stay generated
    clean();
    const g1 = set(mk({}), 'gree-gfh12');
    ok(!acRec(g1) && !g1.cx && ext(g1)['Канальный блок 3.5 кВт'], 'Gree without a drawing');
    const fc = set(mk({ fc: 'water' }), 'midea-mtiu18');
    ok(!acRec(fc) && climPorts(fc).some(q => q.k === 'wsup'), 'a fan coil keeps its ports');
    // --- the fresh air, the service zone
    clean();
    const s1 = set(mk({}), 'midea-mtiu18');
    setProp(s1, 'fresh', '1');
    const fr = acSpigots(s1).find(q => q.role === 'fresh');
    ok(fr && fr.d === 125 && Math.abs(fr.p[0] - (1000 - 440 - 40)) < 0.1, 'fresh air Ø125 on the other side');
    ok(ext(s1)['Патрубок притока Ø125'] && !ext(s1)['Заглушка притока Ø125'], 'its spigot instead of the plug');
    ok(!acChecks(s1).some(c => /Зона обслуживания/.test(c[1])), 'free around');
    addEnt({ type: 'wall', a: P(1000 + 440 + 250, 3000), b: P(1000 + 440 + 250, 7000), th: 100, layer: lay });
    documentState.docVer++;
    ok(acChecks(s1).some(c => /меньше 300 мм/.test(c[1])), 'a wall 200 mm from the connections');
    const hp = XT.ac.accessPoints(s1)[0].p;
    near(hp.x, 1000 + 440 + 200 - 300, 'the hatch by the manual');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
