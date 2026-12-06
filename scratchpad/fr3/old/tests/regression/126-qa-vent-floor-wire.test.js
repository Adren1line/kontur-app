setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const reset = () => {
      S.ents.length = 0;
      documentState.docVer++;
      S.vent = defaultVent();
    };
    const lay = 'Вентиляция';
    const duct = (pts, o = {}) =>
      addEnt({
        type: 'duct',
        pts: pts.map(([x, y]) => P(x, y)),
        shape: 'round',
        d: o.d || 200,
        w: o.d || 200,
        hh: o.d || 200,
        z: o.z ?? 2600,
        sys: o.sys || 'П1',
        flow: 300,
        mat: 'Оцинкованная сталь',
        ins: 0,
        layer: ensureLayer(lay)
      });

    /* --- 1. a duct shorter than 120 mm off a spigot of the unit: the checks do not fall --- */
    reset();
    const ahu = addEnt({ type: 'hvu', kind: 'ahu', model: 'komf-r700f', flow: 500, sysS: 'П1', sysE: 'В1', p: P(1200, 1200), rot: 0, z: 2900, layer: ensureLayer(lay) });
    const sup = hvSpigots(ahu).find(q => q.role === 'sup');
    duct([[sup.p[0], sup.p[1]], [sup.p[0] + 80, sup.p[1]]], { d: 250, z: sup.p[2] });
    changed();
    let err = null;
    try {
      avIssues();
    } catch (e) {
      err = e;
    }
    ok(!err, 'checks with a short duct off the spigot: ' + (err && err.message));

    /* --- 2. a part near the end of a duct is refused, not laid with a reversed stub --- */
    reset();
    const d1 = duct([[1000, 3000], [6000, 3000]]);
    changed();
    const t1 = insertInline('tee', d1, 1, P(5880, 3000), {});
    ok(!t1, 'a tee 120 mm from the end does not fit');
    ok(S.ents.filter(e => e.type === 'duct').length === 1, 'the duct stays whole');
    const t2 = insertInline('tee', d1, 1, P(5000, 3000), {});
    ok(t2, 'a tee in the run');
    for (const d of S.ents.filter(e => e.type === 'duct'))
      ok(dist(d.pts[0], d.pts[d.pts.length - 1]) > 50 && (d.pts[1].x - d.pts[0].x) > 0, 'no reversed piece');

    /* --- 3. ducts follow their own spigot when the count of spigots changes --- */
    reset();
    const ac = addEnt({ type: 'ac', kind: 'duct', model: 'midea-mti24', cap: 7, p: P(8000, 4000), rot: 0, z: 2700, cams: true, cn: 3, cd: 160, rn: 2, rd: 200, sysS: 'К1п', sysR: 'К1з', layer: ensureLayer(lay) });
    changed();
    const sps = acSpigots(ac);
    const ds = sps.map(q => duct([[q.p[0], q.p[1]], [q.p[0] + q.dir[0] * 600, q.p[1] + q.dir[1] * 600]], { d: q.d, z: q.p[2], sys: q.sys }));
    const ret0 = ds[3].pts[0];
    const tok = XT.ac.portsOf(ac);
    ac.cn = 2;
    XT.ac.followPorts(ac, tok);
    const sp2 = acSpigots(ac);
    ok(dist(ds[3].pts[0], ret0) < 1, 'the return ducts stay on their spigots');
    ok(!sp2.some(q => q.role === 'ret' && dist(P(q.p[0], q.p[1]), ds[2].pts[0]) < 1), 'the third supply duct does not jump to a return spigot');

    /* --- 4. move carries the duct ends; the run keeps its direction --- */
    reset();
    const a2 = addEnt({ type: 'hvu', kind: 'ahu', model: 'komf-r700f', flow: 500, sysS: 'П1', sysE: 'В1', p: P(1200, 1200), rot: 0, z: 2900, layer: ensureLayer(lay) });
    const s2 = hvSpigots(a2).find(q => q.role === 'sup');
    const dd = duct([[s2.p[0], s2.p[1]], [s2.p[0] + 2000, s2.p[1]]], { d: 250, z: s2.p[2] });
    changed();
    S.sel = new Set([a2.id]);
    transformSel(p => P(p.x, p.y + 500), 0);
    const s3 = hvSpigots(a2).find(q => q.role === 'sup');
    ok(dist(dd.pts[0], P(s3.p[0], s3.p[1])) < 1, 'the duct end went with the unit');
    const segs = dd.pts.slice(1).map((p, i) => [dd.pts[i], p]);
    ok(segs.every(([p, q]) => Math.abs(p.x - q.x) < 1 || Math.abs(p.y - q.y) < 1), 'the run stays orthogonal (a turn added)');

    /* --- 5. two grilles of different systems are not joined to each other --- */
    reset();
    const g1 = addEnt({ type: 'hvu', kind: 'plen', p: P(4000, 1000), rot: 0, L: 1000, W: 150, H: 200, n: 1, d: 160, conn: 'top', slots: 2, sw: 25, flow: 100, sys: 'В1', z: 2700, layer: ensureLayer(lay) });
    addEnt({ type: 'hvu', kind: 'plen', p: P(4500, 2000), rot: Math.PI, L: 1000, W: 150, H: 200, n: 1, d: 160, conn: 'side', slots: 2, sw: 25, flow: 100, sys: 'П1', z: 2700, layer: ensureLayer(lay) });
    changed();
    flexConnect(g1);
    ok(g1.sys === 'В1', 'the system of the grille is kept');
    ok(!S.ents.some(e => e.type === 'duct' && e.sys === 'П1'), 'no link to the grille of the other system');

    /* --- 6. floors: the covering is counted once; packs over the whole purchase; carpet by the roll --- */
    reset();
    const z1 = addEnt({ type: 'floorz', pts: [P(0, 0), P(4000, 0), P(4000, 3000), P(0, 3000)], pre: 'eng', name: 'А', ffl: 0, layers: floorLayersOf('eng'), slope: { mode: 'none' }, cover: { mat: 'eng', pat: 'deck', size: '190x1900', col: '#b48a5e', trans: {} }, layer: ensureLayer('Полы') });
    const z2 = addEnt({ type: 'floorz', pts: [P(5000, 0), P(8000, 0), P(8000, 3000), P(5000, 3000)], pre: 'eng', name: 'Б', ffl: 0, layers: floorLayersOf('eng'), slope: { mode: 'none' }, cover: { mat: 'eng', pat: 'deck', size: '190x1900', col: '#b48a5e', trans: {} }, layer: ensureLayer('Полы') });
    changed();
    const rows = new Map();
    const put = (sec, k, o, f) => {
      const key = sec + '|' + k;
      if (!rows.has(key)) rows.set(key, { ...o, sec, q: 0, ids: [] });
      f(rows.get(key));
    };
    XT.floorz.spec(z1, put);
    XT.floorz.spec(z2, put);
    const fin = [...rows.values()].filter(r => /Инженерн|доска/i.test(r.name) && r.u === 'м²' && !/выброс/.test(r.name));
    ok(fin.length === 1, 'the covering in one row: ' + fin.map(r => r.sec + ': ' + r.name).join(' | '));
    const pk = [...rows.values()].find(r => r.u === 'уп');
    const M = coverStats(z1).M;
    ok(pk && pk.q === Math.ceil((coverStats(z1).buy + coverStats(z2).buy) / M.pack - 1e-9), 'packs over the whole purchase: ' + (pk && pk.q));
    z1.cover = { mat: 'carpet', pat: 'deck', size: '4000x30000', col: '#888', trans: {} };
    documentState.docVer++;
    const cs = coverStats(z1);
    ok(cs.roll && Math.abs(cs.buy - 4 * 3.2) < 0.01, 'carpet: one strip of 4 m over 3 m + trims: ' + cs.buy);
    ok(!cs.glue, 'no tile adhesive under carpet');

    /* --- 7. wiring: sockets of «Автотрассировка» go low; nothing is routed outside the building --- */
    sample();
    changed();
    S.ents = S.ents.filter(e => e.type !== 'wire');
    documentState.docVer++;
    autoWirePanel();
    const sockW = S.ents.filter(w => w.type === 'wire' && [w.from, w.to].some(id => { const d = byId(id); return d && /^sock/.test(d.kind); }));
    ok(sockW.length && sockW.every(w => w.method !== 'ceil'), 'socket lines low: ' + [...new Set(sockW.map(w => w.method))].join(','));
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 0);
